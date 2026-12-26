use super::*;
use soroban_sdk::Env;

#[test]
fn registers() {
    let env = Env::default();
    env.register(CaseRegistry, ());
}
