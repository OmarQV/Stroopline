use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance, Persistent},
        Address as _, Events, IssuerFlags, Ledger, MockAuth, MockAuthInvoke, StellarAssetContract,
    },
    Event, IntoVal,
};

const OPENED_AT: u64 = 1_800_000_000;

/// A registry, and a dollar whose issuer can freeze. The asset is Stellar's own
/// asset contract, not a mock.
struct Setup {
    env: Env,
    registry: CaseRegistryClient<'static>,
    asset: StellarAssetContract,
    dollar: StellarAssetClient<'static>,
    reporter: Address,
    thief: Address,
    issuer: Address,
    hash: BytesN<32>,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(OPENED_AT);
    let issuer = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(issuer.clone());
    asset.issuer().set_flag(IssuerFlags::RevocableFlag);
    let dollar = StellarAssetClient::new(&env, &asset.address());
    let thief = Address::generate(&env);
    dollar.mint(&thief, &600);
    Setup {
        registry: CaseRegistryClient::new(&env, &env.register(CaseRegistry, ())),
        reporter: Address::generate(&env),
        hash: BytesN::from_array(&env, &[7; 32]),
        env,
        asset,
        dollar,
        thief,
        issuer,
    }
}

impl Setup {
    fn open(&self) -> BytesN<32> {
        self.registry.open(
            &self.reporter,
            &self.hash,
            &self.asset.address(),
            &self.thief,
            &self.issuer,
        )
    }

    /// Only `who` signs, and only this call.
    fn signed_by(&self, who: &Address, call: &'static str, case_id: &BytesN<32>) {
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.registry.address,
                fn_name: call,
                args: (case_id,).into_val(&self.env),
                sub_invokes: &[],
            },
        }]);
    }
}

#[test]
fn opens_a_case() {
    let s = setup();
    let id = s.open();
    assert_eq!(
        s.registry.get(&id),
        Case {
            reporter: s.reporter.clone(),
            case_hash: s.hash.clone(),
            asset: s.asset.address(),
            account: s.thief.clone(),
            responder: s.issuer.clone(),
            status: Status::Open,
            opened_at: OPENED_AT,
            acknowledged_at: None,
            freeze_confirmed_at: None,
            frozen_amount: None,
            closed_at: None,
        }
    );
}

#[test]
fn only_the_reporter_can_open_in_its_name() {
    let s = setup();
    s.env.set_auths(&[]);
    let result = s.registry.try_open(
        &s.reporter,
        &s.hash,
        &s.asset.address(),
        &s.thief,
        &s.issuer,
    );
    assert!(matches!(result, Err(Err(_))));
}

#[test]
fn an_unknown_case_is_an_error() {
    let s = setup();
    let id = &s.hash;
    assert_eq!(s.registry.try_get(id), Err(Ok(Error::CaseNotFound)));
    assert_eq!(s.registry.try_acknowledge(id), Err(Ok(Error::CaseNotFound)));
    assert_eq!(
        s.registry.try_confirm_freeze(id),
        Err(Ok(Error::CaseNotFound))
    );
    assert_eq!(s.registry.try_close(id), Err(Ok(Error::CaseNotFound)));
}

#[test]
fn rejects_an_account_that_is_already_frozen() {
    let s = setup();
    s.dollar.set_authorized(&s.thief, &false);
    let result = s.registry.try_open(
        &s.reporter,
        &s.hash,
        &s.asset.address(),
        &s.thief,
        &s.issuer,
    );
    assert_eq!(result, Err(Ok(Error::AlreadyFrozen)));
}

#[test]
fn rejects_what_the_asset_cannot_answer() {
    let s = setup();
    let open = |asset: &Address, account: &Address| {
        s.registry
            .try_open(&s.reporter, &s.hash, asset, account, &s.issuer)
    };
    let not_an_asset = Address::generate(&s.env);
    assert_eq!(
        open(&not_an_asset, &s.thief),
        Err(Ok(Error::AssetDidNotAnswer))
    );
    // A classic account with no trustline for this asset.
    let no_trustline = Address::from_str(
        &s.env,
        "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
    );
    assert_eq!(
        open(&s.asset.address(), &no_trustline),
        Err(Ok(Error::AssetDidNotAnswer))
    );
}

#[test]
fn rejects_the_same_case_twice() {
    let s = setup();
    let first = s.open();
    let open = |reporter: &Address, account: &Address| {
        s.registry
            .try_open(reporter, &s.hash, &s.asset.address(), account, &s.issuer)
    };
    assert_eq!(open(&s.reporter, &s.thief), Err(Ok(Error::CaseExists)));

    // Another account in the same case file, and another reporter, are new cases.
    let second = open(&s.reporter, &Address::generate(&s.env));
    let third = open(&Address::generate(&s.env), &s.thief);
    assert_ne!(second, Ok(Ok(first.clone())));
    assert_ne!(third, Ok(Ok(first)));
    assert!(second.is_ok() && third.is_ok());
}

#[test]
fn only_the_responder_acknowledges() {
    let s = setup();
    let id = s.open();
    s.signed_by(&s.reporter, "acknowledge", &id);
    assert!(matches!(s.registry.try_acknowledge(&id), Err(Err(_))));

    s.env.ledger().set_timestamp(OPENED_AT + 60);
    s.signed_by(&s.issuer, "acknowledge", &id);
    s.registry.acknowledge(&id);
    let case = s.registry.get(&id);
    assert_eq!(case.status, Status::Acknowledged);
    assert_eq!(case.acknowledged_at, Some(OPENED_AT + 60));

    s.signed_by(&s.issuer, "acknowledge", &id);
    assert_eq!(s.registry.try_acknowledge(&id), Err(Ok(Error::WrongStatus)));
}

#[test]
fn a_freeze_is_confirmed_by_the_asset_and_not_by_the_caller() {
    let s = setup();
    let id = s.open();
    assert_eq!(
        s.registry.try_confirm_freeze(&id),
        Err(Ok(Error::NotFrozen))
    );
    assert_eq!(s.registry.get(&id).status, Status::Open);

    s.dollar.set_authorized(&s.thief, &false);
    s.env.ledger().set_timestamp(OPENED_AT + 90);
    s.env.set_auths(&[]); // nobody signs
    assert_eq!(s.registry.confirm_freeze(&id), 600);
    let case = s.registry.get(&id);
    assert_eq!(case.status, Status::Frozen);
    assert_eq!(case.freeze_confirmed_at, Some(OPENED_AT + 90));
    assert_eq!(case.frozen_amount, Some(600));
    assert_eq!(
        s.registry.try_confirm_freeze(&id),
        Err(Ok(Error::WrongStatus))
    );
}

#[test]
fn a_freeze_can_be_confirmed_after_the_acknowledgement() {
    let s = setup();
    let id = s.open();
    s.registry.acknowledge(&id);
    s.dollar.set_authorized(&s.thief, &false);
    s.registry.confirm_freeze(&id);
    let case = s.registry.get(&id);
    assert_eq!(case.status, Status::Frozen);
    assert_eq!(case.acknowledged_at, Some(OPENED_AT));
}

/// With an asset that requires approval, a thief can empty the account and
/// recreate it unapproved. It looks frozen, so the amount has to say it is empty.
#[test]
fn an_emptied_account_is_recorded_with_zero() {
    let s = setup();
    let emptied = Address::generate(&s.env);
    let id = s.registry.open(
        &s.reporter,
        &s.hash,
        &s.asset.address(),
        &emptied,
        &s.issuer,
    );
    s.asset.issuer().set_flag(IssuerFlags::RequiredFlag);
    assert_eq!(s.registry.confirm_freeze(&id), 0);
    assert_eq!(s.registry.get(&id).frozen_amount, Some(0));
}

#[test]
fn only_the_reporter_closes_and_the_record_stays() {
    let s = setup();
    let id = s.open();
    s.dollar.set_authorized(&s.thief, &false);
    s.registry.confirm_freeze(&id);
    s.signed_by(&s.issuer, "close", &id);
    assert!(matches!(s.registry.try_close(&id), Err(Err(_))));

    s.env.ledger().set_timestamp(OPENED_AT + 120);
    s.signed_by(&s.reporter, "close", &id);
    s.registry.close(&id);
    let case = s.registry.get(&id);
    assert_eq!(case.status, Status::Closed);
    assert_eq!(case.closed_at, Some(OPENED_AT + 120));
    assert_eq!(case.frozen_amount, Some(600));
}

#[test]
fn a_closed_case_does_not_change() {
    let s = setup();
    let id = s.open();
    s.registry.close(&id);
    s.dollar.set_authorized(&s.thief, &false);
    let wrong = Error::WrongStatus;
    assert_eq!(s.registry.try_acknowledge(&id), Err(Ok(wrong)));
    assert_eq!(s.registry.try_confirm_freeze(&id), Err(Ok(wrong)));
    assert_eq!(s.registry.try_close(&id), Err(Ok(wrong)));
}

#[test]
fn every_change_emits_an_event() {
    let s = setup();
    let registry = &s.registry.address;
    // Each check reads the events of the last call only.
    let last = || s.env.events().all().filter_by_contract(registry);

    let case_id = s.open();
    let opened = Opened {
        case_id: case_id.clone(),
        responder: s.issuer.clone(),
        case_hash: s.hash.clone(),
    };
    assert_eq!(last(), [opened.to_xdr(&s.env, registry)]);

    s.registry.acknowledge(&case_id);
    let acknowledged = Acknowledged {
        case_id: case_id.clone(),
    };
    assert_eq!(last(), [acknowledged.to_xdr(&s.env, registry)]);

    s.dollar.set_authorized(&s.thief, &false);
    s.registry.confirm_freeze(&case_id);
    let confirmed = FreezeConfirmed {
        case_id: case_id.clone(),
        amount: 600,
    };
    assert_eq!(last(), [confirmed.to_xdr(&s.env, registry)]);

    s.registry.close(&case_id);
    let closed = Closed { case_id };
    assert_eq!(last(), [closed.to_xdr(&s.env, registry)]);
}

#[test]
fn every_write_extends_the_life_of_the_case() {
    let s = setup();
    s.env.ledger().set_max_entry_ttl(LIFE * 2);
    let life = |id: &BytesN<32>| {
        s.env.as_contract(&s.registry.address, || {
            (
                s.env.storage().persistent().get_ttl(id),
                s.env.storage().instance().get_ttl(),
            )
        })
    };
    let id = s.open();
    assert_eq!(life(&id), (LIFE, LIFE));

    let later = s.env.ledger().sequence() + 30 * DAY;
    s.env.ledger().set_sequence_number(later);
    assert_eq!(life(&id), (LIFE - 30 * DAY, LIFE - 30 * DAY));
    s.registry.acknowledge(&id);
    assert_eq!(life(&id), (LIFE, LIFE));
}

/// Differential check against a small independent state machine. Enumerate
/// every four-step sequence, including retries and calls after closure.
#[test]
fn all_short_lifecycles_preserve_evidence() {
    let s = setup();
    for sequence in 0u32..256 {
        let account = Address::generate(&s.env);
        let amount = i128::from(sequence) + 1;
        s.dollar.mint(&account, &amount);
        let id = s.registry.open(
            &s.reporter,
            &s.hash,
            &s.asset.address(),
            &account,
            &s.issuer,
        );
        let mut model = s.registry.get(&id);
        let mut locked = false;
        for step in 0..4 {
            let now = OPENED_AT + u64::from(sequence) * 4 + step + 1;
            s.env.ledger().set_timestamp(now);
            match (sequence >> (2 * step)) & 3 {
                0 => {
                    locked = !locked;
                    s.dollar.set_authorized(&account, &!locked);
                }
                1 => {
                    let result = s.registry.try_acknowledge(&id);
                    if model.status == Status::Open {
                        assert_eq!(result, Ok(Ok(())));
                        model.acknowledged_at = Some(now);
                        model.status = Status::Acknowledged;
                    } else {
                        assert_eq!(result, Err(Ok(Error::WrongStatus)));
                    }
                }
                2 => {
                    let result = s.registry.try_confirm_freeze(&id);
                    if matches!(model.status, Status::Closed | Status::Frozen) {
                        assert_eq!(result, Err(Ok(Error::WrongStatus)));
                    } else if !locked {
                        assert_eq!(result, Err(Ok(Error::NotFrozen)));
                    } else {
                        assert_eq!(result, Ok(Ok(amount)));
                        model.freeze_confirmed_at = Some(now);
                        model.frozen_amount = Some(amount);
                        model.status = Status::Frozen;
                    }
                }
                _ => {
                    let result = s.registry.try_close(&id);
                    if model.status == Status::Closed {
                        assert_eq!(result, Err(Ok(Error::WrongStatus)));
                    } else {
                        assert_eq!(result, Ok(Ok(())));
                        model.closed_at = Some(now);
                        model.status = Status::Closed;
                    }
                }
            }
            assert_eq!(
                s.registry.get(&id),
                model,
                "sequence {sequence}, step {step}"
            );
        }
    }
}
