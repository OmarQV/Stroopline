//! Public record of stolen-fund cases. It holds no money and blocks nobody.
//!
//! It proves when a case was opened, when the responder saw it, and that the
//! asset itself later said the account was frozen. It does not prove that the
//! reporter is right.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, xdr::ToXdr, Address, BytesN, Env,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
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
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    CaseNotFound = 1,
}

#[contract]
pub struct CaseRegistry;

#[contractimpl]
impl CaseRegistry {
    /// Opens a case for one account and one asset, and returns its id.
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
        let case = Case {
            reporter,
            case_hash,
            asset,
            account,
            responder,
            status: Status::Open,
            opened_at: env.ledger().timestamp(),
        };
        save(&env, &case_id, &case);
        Ok(case_id)
    }

    pub fn get(env: Env, case_id: BytesN<32>) -> Result<Case, Error> {
        load(&env, &case_id)
    }
}

fn load(env: &Env, case_id: &BytesN<32>) -> Result<Case, Error> {
    let case = env.storage().persistent().get(case_id);
    case.ok_or(Error::CaseNotFound)
}

fn save(env: &Env, case_id: &BytesN<32>, case: &Case) {
    env.storage().persistent().set(case_id, case);
}

#[cfg(test)]
mod test;
