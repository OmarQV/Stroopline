//! Public record of stolen-fund cases. It holds no money and blocks nobody.
//!
//! It proves when a case was opened, when the responder saw it, and that the
//! asset itself later said the account was frozen. It does not prove that the
//! reporter is right.
#![no_std]

use soroban_sdk::{contract, contractimpl};

#[contract]
pub struct CaseRegistry;

#[contractimpl]
impl CaseRegistry {}

#[cfg(test)]
mod test;
