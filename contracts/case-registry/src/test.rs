use super::*;
use soroban_sdk::testutils::{Address as _, Ledger, StellarAssetContract};

const OPENED_AT: u64 = 1_800_000_000;

/// A registry, and a dollar from Stellar's own asset contract, not a mock.
struct Setup {
    env: Env,
    registry: CaseRegistryClient<'static>,
    asset: StellarAssetContract,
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
    let thief = Address::generate(&env);
    Setup {
        registry: CaseRegistryClient::new(&env, &env.register(CaseRegistry, ())),
        reporter: Address::generate(&env),
        hash: BytesN::from_array(&env, &[7; 32]),
        env,
        asset,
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
}
