//! Public record of stolen-fund cases. It holds no money and blocks nobody.
//!
//! It proves when a case was opened, when the responder saw it, and that the
//! asset itself later said the account was frozen. It does not prove that the
//! reporter is right.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::StellarAssetClient,
    xdr::ToXdr, Address, BytesN, Env,
};

const DAY: u32 = 17_280; // ledgers, at 5 seconds each
const LIFE: u32 = 120 * DAY;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Acknowledged,
    Frozen,
    Closed,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Case {
    pub reporter: Address,
    /// SHA-256 of the case file.
    pub case_hash: BytesN<32>,
    /// Contract address of the asset. Whoever reads the case must check that it
    /// belongs to the asset's code and issuer: any contract can answer here.
    pub asset: Address,
    pub account: Address,
    /// Who is asked to act: usually the issuer.
    pub responder: Address,
    pub status: Status,
    pub opened_at: u64,
    pub acknowledged_at: Option<u64>,
    /// When the freeze was confirmed here. The freeze itself happened earlier.
    pub freeze_confirmed_at: Option<u64>,
    /// Balance at that moment. Zero means the money had already left.
    pub frozen_amount: Option<i128>,
    pub closed_at: Option<u64>,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    CaseNotFound = 1,
    CaseExists = 2,
    /// The account was frozen before the case was opened.
    AlreadyFrozen = 3,
    /// The asset says the account can still move its balance.
    NotFrozen = 4,
    /// Not an asset contract, or the account does not hold the asset.
    AssetDidNotAnswer = 5,
    /// The case is not in a state that allows this step.
    WrongStatus = 6,
}

#[contractevent]
pub struct Opened {
    #[topic]
    pub case_id: BytesN<32>,
    #[topic]
    pub responder: Address,
    pub case_hash: BytesN<32>,
}

#[contractevent]
pub struct Acknowledged {
    #[topic]
    pub case_id: BytesN<32>,
}

#[contractevent]
pub struct FreezeConfirmed {
    #[topic]
    pub case_id: BytesN<32>,
    pub amount: i128,
}

#[contractevent]
pub struct Closed {
    #[topic]
    pub case_id: BytesN<32>,
}

#[contract]
pub struct CaseRegistry;

#[contractimpl]
impl CaseRegistry {
    /// Opens a case for one account and one asset, and returns its id.
    /// Fails if the asset says the account is already frozen.
    pub fn open(
        env: Env,
        reporter: Address,
        case_hash: BytesN<32>,
        asset: Address,
        account: Address,
        responder: Address,
    ) -> Result<BytesN<32>, Error> {
        reporter.require_auth();
        // The reporter is part of the id, so nobody can take a case first.
        let case_id = env
            .crypto()
            .sha256(&(&reporter, &case_hash, &asset, &account).to_xdr(&env))
            .to_bytes();
        if env.storage().persistent().has(&case_id) {
            return Err(Error::CaseExists);
        }
        if is_frozen(&env, &asset, &account)? {
            return Err(Error::AlreadyFrozen);
        }
        let case = Case {
            reporter,
            case_hash: case_hash.clone(),
            asset,
            account,
            responder: responder.clone(),
            status: Status::Open,
            opened_at: env.ledger().timestamp(),
            acknowledged_at: None,
            freeze_confirmed_at: None,
            frozen_amount: None,
            closed_at: None,
        };
        save(&env, &case_id, &case);
        Opened {
            case_id: case_id.clone(),
            responder,
            case_hash,
        }
        .publish(&env);
        Ok(case_id)
    }

    /// The responder says it has seen the case.
    pub fn acknowledge(env: Env, case_id: BytesN<32>) -> Result<(), Error> {
        let mut case = load(&env, &case_id)?;
        case.responder.require_auth();
        if case.status != Status::Open {
            return Err(Error::WrongStatus);
        }
        case.status = Status::Acknowledged;
        case.acknowledged_at = Some(env.ledger().timestamp());
        save(&env, &case_id, &case);
        Acknowledged { case_id }.publish(&env);
        Ok(())
    }

    /// Asks the asset whether the account is frozen, and records it if so.
    /// Anyone can call it: the answer comes from the asset, not from the caller.
    pub fn confirm_freeze(env: Env, case_id: BytesN<32>) -> Result<i128, Error> {
        let mut case = load(&env, &case_id)?;
        if !matches!(case.status, Status::Open | Status::Acknowledged) {
            return Err(Error::WrongStatus);
        }
        if !is_frozen(&env, &case.asset, &case.account)? {
            return Err(Error::NotFrozen);
        }
        let amount = match StellarAssetClient::new(&env, &case.asset).try_balance(&case.account) {
            Ok(Ok(amount)) => amount,
            _ => return Err(Error::AssetDidNotAnswer),
        };
        case.status = Status::Frozen;
        case.freeze_confirmed_at = Some(env.ledger().timestamp());
        case.frozen_amount = Some(amount);
        save(&env, &case_id, &case);
        FreezeConfirmed { case_id, amount }.publish(&env);
        Ok(amount)
    }

    /// The reporter closes or withdraws the case. What was recorded stays.
    pub fn close(env: Env, case_id: BytesN<32>) -> Result<(), Error> {
        let mut case = load(&env, &case_id)?;
        case.reporter.require_auth();
        if case.status == Status::Closed {
            return Err(Error::WrongStatus);
        }
        case.status = Status::Closed;
        case.closed_at = Some(env.ledger().timestamp());
        save(&env, &case_id, &case);
        Closed { case_id }.publish(&env);
        Ok(())
    }

    pub fn get(env: Env, case_id: BytesN<32>) -> Result<Case, Error> {
        load(&env, &case_id)
    }
}

fn is_frozen(env: &Env, asset: &Address, account: &Address) -> Result<bool, Error> {
    match StellarAssetClient::new(env, asset).try_authorized(account) {
        Ok(Ok(authorized)) => Ok(!authorized),
        _ => Err(Error::AssetDidNotAnswer),
    }
}

fn load(env: &Env, case_id: &BytesN<32>) -> Result<Case, Error> {
    let case = env.storage().persistent().get(case_id);
    case.ok_or(Error::CaseNotFound)
}

fn save(env: &Env, case_id: &BytesN<32>, case: &Case) {
    env.storage().persistent().set(case_id, case);
    // Keep the case and the contract readable for LIFE after the last change.
    env.storage()
        .persistent()
        .extend_ttl(case_id, LIFE - DAY, LIFE);
    env.storage().instance().extend_ttl(LIFE - DAY, LIFE);
}

#[cfg(test)]
mod test;
