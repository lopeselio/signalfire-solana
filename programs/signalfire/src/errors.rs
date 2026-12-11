use anchor_lang::prelude::*;

#[error_code]
pub enum SfError {
    #[msg("Only the program's upgrade authority can do this")]
    NotAdmin,
    #[msg("Only a registered scout can do this")]
    NotScout,
    #[msg("Only the startup's founder can do this")]
    NotFounder,
    #[msg("A symbol is 2 to 8 characters of A-Z and 0-9")]
    BadSymbol,
    #[msg("Text too long")]
    TooLong,
    #[msg("A constraint is outside the hub's hard limits")]
    BadConstraints,
    #[msg("The council starts with 1 to 8 members")]
    BadCouncil,
    #[msg("The market isn't open yet")]
    NotOpen,
    #[msg("Already open")]
    AlreadyOpen,
    #[msg("Amount is zero or too large")]
    BadAmount,
    #[msg("Fewer tokens than the slippage limit allows")]
    Slippage,
    #[msg("The curve is sold out")]
    SoldOut,
    #[msg("Wrong mint")]
    WrongMint,
    #[msg("Wrong campaign")]
    WrongCampaign,
    #[msg("A creator name is 3 to 24 characters of a-z, 0-9 and '-'")]
    BadName,
    #[msg("That name is taken")]
    NameTaken,
    #[msg("This creator isn't waiting for vetting")]
    NotApplied,
    #[msg("Only admitted creators can bid")]
    NotAdmitted,
    #[msg("The creator registry is full")]
    RegistryFull,
    #[msg("Budget above the startup's campaign cap or its free treasury")]
    OverBudget,
    #[msg("Windows must be between 1 minute and 30 days")]
    BadWindow,
    #[msg("Target must be 1 to 10,000 buyers")]
    BadTarget,
    #[msg("Not in this phase")]
    WrongPhase,
    #[msg("Too early")]
    TooEarly,
    #[msg("Too late")]
    TooLate,
    #[msg("Too many bids")]
    TooManyBids,
    #[msg("The opening doesn't match the sealed bid")]
    BadOpening,
    #[msg("Already revealed")]
    AlreadyRevealed,
    #[msg("Every bid of the campaign must be passed, once, with its creator")]
    BadBidList,
    #[msg("Only council members who joined before the proposal can vote")]
    NotVoter,
    #[msg("Already voted")]
    AlreadyVoted,
    #[msg("The treasury can't cover this campaign right now")]
    TreasuryShort,
    #[msg("Not enough tokens to join the council")]
    BelowMinimum,
    #[msg("Already a member")]
    AlreadyMember,
    #[msg("Not a member")]
    NotMember,
    #[msg("The council is full")]
    CouncilFull,
    #[msg("The holder still has enough tokens")]
    StillHolds,
    #[msg("No milestone is unlocked")]
    NothingUnlocked,
    #[msg("Wrong payee account")]
    WrongPayee,
    #[msg("Arithmetic overflow")]
    Overflow,
}
