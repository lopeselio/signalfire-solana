/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/signalfire.json`.
 */
export type Signalfire = {
  "address": "BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF",
  "metadata": {
    "name": "signalfire",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Signalfire: attention tokens whose trading fees can only fund a startup's marketing treasury"
  },
  "instructions": [
    {
      "name": "applyCreator",
      "discriminator": [
        187,
        125,
        102,
        126,
        41,
        165,
        19,
        90
      ],
      "accounts": [
        {
          "name": "wallet",
          "writable": true,
          "signer": true
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "profileHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "buy",
      "discriminator": [
        102,
        6,
        61,
        18,
        1,
        218,
        235,
        234
      ],
      "accounts": [
        {
          "name": "trader",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "startup"
          ]
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "supply",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  117,
                  112,
                  112,
                  108,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "reserve",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  115,
                  101,
                  114,
                  118,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "traderQuote",
          "writable": true
        },
        {
          "name": "traderTokens",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "record",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  121,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ]
          }
        },
        {
          "name": "trades",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "campaign",
          "docs": [
            "The campaign whose referral link the buyer came through, if any."
          ],
          "writable": true,
          "optional": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "usdcIn",
          "type": "u64"
        },
        {
          "name": "minTokensOut",
          "type": "u64"
        },
        {
          "name": "refCampaign",
          "type": {
            "option": "u32"
          }
        }
      ]
    },
    {
      "name": "claimMilestone",
      "discriminator": [
        211,
        134,
        152,
        37,
        3,
        82,
        214,
        189
      ],
      "accounts": [
        {
          "name": "cranker",
          "docs": [
            "Anyone may crank a payout; they pay the rent of the audit entry."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "campaign.winner",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "payee",
          "docs": [
            "The winner's USDC account: the payee allowlist is exactly one wallet, the campaign's winner."
          ],
          "writable": true
        },
        {
          "name": "audit",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  100,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config.audit_len",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "commitBid",
      "discriminator": [
        149,
        237,
        198,
        113,
        53,
        66,
        70,
        76
      ],
      "accounts": [
        {
          "name": "wallet",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "creator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        },
        {
          "name": "bid",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  105,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "campaign.id",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "walletQuote",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "hash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "createCampaign",
      "discriminator": [
        111,
        131,
        187,
        98,
        160,
        193,
        114,
        244
      ],
      "accounts": [
        {
          "name": "founder",
          "writable": true,
          "signer": true,
          "relations": [
            "startup"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup"
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "config.campaigns",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "title",
          "type": "string"
        },
        {
          "name": "brief",
          "type": "string"
        },
        {
          "name": "target",
          "type": "u32"
        },
        {
          "name": "budget",
          "type": "u64"
        },
        {
          "name": "commitSecs",
          "type": "i64"
        },
        {
          "name": "revealSecs",
          "type": "i64"
        },
        {
          "name": "durationSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "expireCampaign",
      "discriminator": [
        229,
        143,
        4,
        1,
        143,
        221,
        0,
        6
      ],
      "accounts": [
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "campaign.winner",
                "account": "campaign"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "initialize",
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "registry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "program",
          "docs": [
            "Only the program's upgrade authority may initialize, so nobody can front-run the deploy."
          ],
          "address": "BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF"
        },
        {
          "name": "programData"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "joinHolders",
      "discriminator": [
        234,
        183,
        132,
        65,
        228,
        117,
        62,
        47
      ],
      "accounts": [
        {
          "name": "holder",
          "signer": true
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "holderTokens",
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "holder"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "startup.mint",
                "account": "startup"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        }
      ],
      "args": []
    },
    {
      "name": "launchStartup",
      "discriminator": [
        142,
        178,
        57,
        25,
        55,
        173,
        171,
        9
      ],
      "accounts": [
        {
          "name": "founder",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  114,
                  116,
                  117,
                  112
                ]
              },
              {
                "kind": "arg",
                "path": "symbol"
              }
            ]
          }
        },
        {
          "name": "mint",
          "docs": [
            "The attention token: Token-2022 with its metadata on the mint. No freeze authority; the mint authority is",
            "removed in open_market once the whole supply sits on the curve."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "trades",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "symbol",
          "type": "string"
        },
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "pitch",
          "type": "string"
        },
        {
          "name": "uri",
          "type": "string"
        },
        {
          "name": "github",
          "type": "string"
        },
        {
          "name": "repo",
          "type": "string"
        },
        {
          "name": "council",
          "type": {
            "vec": "pubkey"
          }
        },
        {
          "name": "constraints",
          "type": {
            "option": {
              "defined": {
                "name": "constraints"
              }
            }
          }
        }
      ]
    },
    {
      "name": "openMarket",
      "discriminator": [
        116,
        19,
        123,
        75,
        217,
        244,
        69,
        44
      ],
      "accounts": [
        {
          "name": "founder",
          "writable": true,
          "signer": true,
          "relations": [
            "startup"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "mint",
          "writable": true,
          "relations": [
            "startup"
          ]
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "supply",
          "docs": [
            "The curve's unsold tokens."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  117,
                  112,
                  112,
                  108,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "reserve",
          "docs": [
            "The curve's USDC reserve: always enough to buy back every token in circulation."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  115,
                  101,
                  114,
                  118,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "docs": [
            "The marketing treasury. Its only way out is claim_milestone."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "pruneHolder",
      "discriminator": [
        105,
        110,
        232,
        203,
        14,
        213,
        228,
        170
      ],
      "accounts": [
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "memberTokens"
        }
      ],
      "args": [
        {
          "name": "member",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "publishEvidence",
      "discriminator": [
        243,
        125,
        137,
        196,
        177,
        55,
        69,
        203
      ],
      "accounts": [
        {
          "name": "scout",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "hash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "uri",
          "type": "string"
        }
      ]
    },
    {
      "name": "revealBid",
      "discriminator": [
        48,
        73,
        28,
        255,
        202,
        126,
        236,
        196
      ],
      "accounts": [
        {
          "name": "wallet",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "creator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        },
        {
          "name": "bid",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  105,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "campaign.id",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "walletQuote",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "price",
          "type": "u64"
        },
        {
          "name": "pitchHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "salt",
          "type": "string"
        }
      ]
    },
    {
      "name": "revokeCreator",
      "discriminator": [
        181,
        239,
        20,
        154,
        109,
        44,
        75,
        70
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "registry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "creator.wallet",
                "account": "creator"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "sell",
      "discriminator": [
        51,
        230,
        133,
        164,
        1,
        127,
        131,
        173
      ],
      "accounts": [
        {
          "name": "trader",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "startup"
          ]
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "supply",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  117,
                  112,
                  112,
                  108,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "reserve",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  115,
                  101,
                  114,
                  118,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "traderQuote",
          "writable": true
        },
        {
          "name": "traderTokens",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "record",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  121,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ]
          }
        },
        {
          "name": "trades",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "startup"
              }
            ]
          }
        },
        {
          "name": "campaign",
          "docs": [
            "The campaign whose referral link the buyer came through, if any."
          ],
          "writable": true,
          "optional": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "quoteTokenProgram"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "tokens",
          "type": "u64"
        },
        {
          "name": "minUsdcOut",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setConstraints",
      "discriminator": [
        73,
        14,
        182,
        122,
        24,
        93,
        223,
        81
      ],
      "accounts": [
        {
          "name": "founder",
          "signer": true,
          "relations": [
            "startup"
          ]
        },
        {
          "name": "startup",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "constraints",
          "type": {
            "defined": {
              "name": "constraints"
            }
          }
        }
      ]
    },
    {
      "name": "setLinks",
      "discriminator": [
        29,
        176,
        9,
        159,
        40,
        107,
        121,
        103
      ],
      "accounts": [
        {
          "name": "founder",
          "signer": true,
          "relations": [
            "startup"
          ]
        },
        {
          "name": "startup",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "github",
          "type": "string"
        },
        {
          "name": "repo",
          "type": "string"
        }
      ]
    },
    {
      "name": "setScout",
      "discriminator": [
        179,
        247,
        195,
        115,
        121,
        153,
        133,
        231
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "scout",
          "type": "pubkey"
        },
        {
          "name": "enabled",
          "type": "bool"
        }
      ]
    },
    {
      "name": "settleAuction",
      "discriminator": [
        246,
        196,
        183,
        98,
        222,
        139,
        46,
        133
      ],
      "accounts": [
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "vetCreator",
      "discriminator": [
        168,
        1,
        20,
        145,
        133,
        139,
        75,
        233
      ],
      "accounts": [
        {
          "name": "scout",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "registry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "creator.wallet",
                "account": "creator"
              }
            ]
          }
        },
        {
          "name": "audit",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  100,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config.audit_len",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "reportHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "vote",
      "discriminator": [
        227,
        110,
        155,
        23,
        136,
        126,
        172,
        25
      ],
      "accounts": [
        {
          "name": "voter",
          "signer": true
        },
        {
          "name": "startup",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true
        },
        {
          "name": "creator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "campaign.winner",
                "account": "campaign"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "approve",
          "type": "bool"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "auditEntry",
      "discriminator": [
        254,
        88,
        234,
        107,
        205,
        16,
        148,
        113
      ]
    },
    {
      "name": "bid",
      "discriminator": [
        143,
        246,
        48,
        245,
        42,
        145,
        180,
        88
      ]
    },
    {
      "name": "buyer",
      "discriminator": [
        212,
        193,
        28,
        181,
        26,
        219,
        85,
        174
      ]
    },
    {
      "name": "campaign",
      "discriminator": [
        50,
        40,
        49,
        11,
        157,
        220,
        229,
        192
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "creator",
      "discriminator": [
        237,
        37,
        233,
        153,
        165,
        132,
        54,
        103
      ]
    },
    {
      "name": "registry",
      "discriminator": [
        47,
        174,
        110,
        246,
        184,
        182,
        252,
        218
      ]
    },
    {
      "name": "startup",
      "discriminator": [
        99,
        107,
        22,
        203,
        78,
        40,
        25,
        207
      ]
    },
    {
      "name": "tradeRing",
      "discriminator": [
        229,
        183,
        242,
        53,
        42,
        180,
        62,
        82
      ]
    }
  ],
  "events": [
    {
      "name": "payoutDecided",
      "discriminator": [
        136,
        11,
        246,
        172,
        238,
        37,
        129,
        212
      ]
    },
    {
      "name": "traded",
      "discriminator": [
        225,
        202,
        73,
        175,
        147,
        43,
        160,
        150
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notAdmin",
      "msg": "Only the program's upgrade authority can do this"
    },
    {
      "code": 6001,
      "name": "notScout",
      "msg": "Only a registered scout can do this"
    },
    {
      "code": 6002,
      "name": "notFounder",
      "msg": "Only the startup's founder can do this"
    },
    {
      "code": 6003,
      "name": "badSymbol",
      "msg": "A symbol is 2 to 8 characters of A-Z and 0-9"
    },
    {
      "code": 6004,
      "name": "tooLong",
      "msg": "Text too long"
    },
    {
      "code": 6005,
      "name": "badConstraints",
      "msg": "A constraint is outside the hub's hard limits"
    },
    {
      "code": 6006,
      "name": "badCouncil",
      "msg": "The council starts with 1 to 8 members"
    },
    {
      "code": 6007,
      "name": "notOpen",
      "msg": "The market isn't open yet"
    },
    {
      "code": 6008,
      "name": "alreadyOpen",
      "msg": "Already open"
    },
    {
      "code": 6009,
      "name": "badAmount",
      "msg": "Amount is zero or too large"
    },
    {
      "code": 6010,
      "name": "slippage",
      "msg": "Fewer tokens than the slippage limit allows"
    },
    {
      "code": 6011,
      "name": "soldOut",
      "msg": "The curve is sold out"
    },
    {
      "code": 6012,
      "name": "wrongMint",
      "msg": "Wrong mint"
    },
    {
      "code": 6013,
      "name": "wrongCampaign",
      "msg": "Wrong campaign"
    },
    {
      "code": 6014,
      "name": "badName",
      "msg": "A creator name is 3 to 24 characters of a-z, 0-9 and '-'"
    },
    {
      "code": 6015,
      "name": "nameTaken",
      "msg": "That name is taken"
    },
    {
      "code": 6016,
      "name": "notApplied",
      "msg": "This creator isn't waiting for vetting"
    },
    {
      "code": 6017,
      "name": "notAdmitted",
      "msg": "Only admitted creators can bid"
    },
    {
      "code": 6018,
      "name": "registryFull",
      "msg": "The creator registry is full"
    },
    {
      "code": 6019,
      "name": "overBudget",
      "msg": "Budget above the startup's campaign cap or its free treasury"
    },
    {
      "code": 6020,
      "name": "badWindow",
      "msg": "Windows must be between 1 minute and 30 days"
    },
    {
      "code": 6021,
      "name": "badTarget",
      "msg": "Target must be 1 to 10,000 buyers"
    },
    {
      "code": 6022,
      "name": "wrongPhase",
      "msg": "Not in this phase"
    },
    {
      "code": 6023,
      "name": "tooEarly",
      "msg": "Too early"
    },
    {
      "code": 6024,
      "name": "tooLate",
      "msg": "Too late"
    },
    {
      "code": 6025,
      "name": "tooManyBids",
      "msg": "Too many bids"
    },
    {
      "code": 6026,
      "name": "badOpening",
      "msg": "The opening doesn't match the sealed bid"
    },
    {
      "code": 6027,
      "name": "alreadyRevealed",
      "msg": "Already revealed"
    },
    {
      "code": 6028,
      "name": "badBidList",
      "msg": "Every bid of the campaign must be passed, once, with its creator"
    },
    {
      "code": 6029,
      "name": "notVoter",
      "msg": "Only council members who joined before the proposal can vote"
    },
    {
      "code": 6030,
      "name": "alreadyVoted",
      "msg": "Already voted"
    },
    {
      "code": 6031,
      "name": "treasuryShort",
      "msg": "The treasury can't cover this campaign right now"
    },
    {
      "code": 6032,
      "name": "belowMinimum",
      "msg": "Not enough tokens to join the council"
    },
    {
      "code": 6033,
      "name": "alreadyMember",
      "msg": "Already a member"
    },
    {
      "code": 6034,
      "name": "notMember",
      "msg": "Not a member"
    },
    {
      "code": 6035,
      "name": "councilFull",
      "msg": "The council is full"
    },
    {
      "code": 6036,
      "name": "stillHolds",
      "msg": "The holder still has enough tokens"
    },
    {
      "code": 6037,
      "name": "nothingUnlocked",
      "msg": "No milestone is unlocked"
    },
    {
      "code": 6038,
      "name": "wrongPayee",
      "msg": "Wrong payee account"
    },
    {
      "code": 6039,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "auditEntry",
      "docs": [
        "One spend-policy or admission decision, kept forever."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "index",
            "type": "u64"
          },
          {
            "name": "ts",
            "type": "i64"
          },
          {
            "name": "kind",
            "type": "u8"
          },
          {
            "name": "startup",
            "type": "pubkey"
          },
          {
            "name": "campaign",
            "type": "u32"
          },
          {
            "name": "milestone",
            "type": "u8"
          },
          {
            "name": "payee",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "outcome",
            "type": "u8"
          },
          {
            "name": "flags",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "bid",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "u32"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "hash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "committed",
            "type": "i64"
          },
          {
            "name": "revealed",
            "type": "bool"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "pitchHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "credible",
            "type": "bool"
          },
          {
            "name": "bond",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "buyer",
      "docs": [
        "One wallet's history with one startup's token: how first-time buyers are told apart."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "startup",
            "type": "pubkey"
          },
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "firstBuy",
            "type": "i64"
          },
          {
            "name": "bought",
            "type": "u64"
          },
          {
            "name": "sold",
            "type": "u64"
          },
          {
            "name": "campaign",
            "docs": [
              "The campaign this buyer counted for, or NO_CAMPAIGN."
            ],
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "campaign",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "id",
            "type": "u32"
          },
          {
            "name": "startup",
            "type": "pubkey"
          },
          {
            "name": "title",
            "type": "string"
          },
          {
            "name": "brief",
            "type": "string"
          },
          {
            "name": "target",
            "docs": [
              "New buyers wanted."
            ],
            "type": "u32"
          },
          {
            "name": "budget",
            "docs": [
              "Micro-USDC."
            ],
            "type": "u64"
          },
          {
            "name": "created",
            "type": "i64"
          },
          {
            "name": "commitEnd",
            "type": "i64"
          },
          {
            "name": "revealEnd",
            "type": "i64"
          },
          {
            "name": "duration",
            "docs": [
              "Seconds the campaign runs once funded."
            ],
            "type": "i64"
          },
          {
            "name": "phase",
            "type": {
              "defined": {
                "name": "phase"
              }
            }
          },
          {
            "name": "bids",
            "type": "u8"
          },
          {
            "name": "revealed",
            "type": "u8"
          },
          {
            "name": "winner",
            "type": "pubkey"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "proposed",
            "type": "i64"
          },
          {
            "name": "councilSize",
            "type": "u8"
          },
          {
            "name": "yes",
            "type": "u8"
          },
          {
            "name": "no",
            "type": "u8"
          },
          {
            "name": "voters",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "funded",
            "type": "i64"
          },
          {
            "name": "deadline",
            "type": "i64"
          },
          {
            "name": "results",
            "type": "u32"
          },
          {
            "name": "paid",
            "type": "u64"
          },
          {
            "name": "milestonesPaid",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "docs": [
              "The quote mint: Circle's devnet USDC (6 decimals) in the deployed hub."
            ],
            "type": "pubkey"
          },
          {
            "name": "scouts",
            "docs": [
              "Scouts vet creators and publish evidence bundles. They never move money."
            ],
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "startups",
            "type": "u32"
          },
          {
            "name": "campaigns",
            "type": "u32"
          },
          {
            "name": "auditLen",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "constraints",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaignCap",
            "docs": [
              "The largest budget a single campaign may have."
            ],
            "type": "u64"
          },
          {
            "name": "maxPayout",
            "docs": [
              "A single payout above this is held."
            ],
            "type": "u64"
          },
          {
            "name": "payoutsPerHour",
            "docs": [
              "More payouts than this in an hour are held."
            ],
            "type": "u8"
          },
          {
            "name": "minBidBps",
            "docs": [
              "A bid below budget·min_bid_bps/10⁴ is not credible."
            ],
            "type": "u16"
          },
          {
            "name": "minHolderTokens",
            "docs": [
              "Raw token units a wallet must hold to join (and stay on) the holders' council."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "creator",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "profileHash",
            "docs": [
              "sha256 of the profile text the creator applied with."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "reportHash",
            "docs": [
              "sha256 of the scout's vetting report (the report itself is published offchain with its proof)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "creatorStatus"
              }
            }
          },
          {
            "name": "applied",
            "type": "i64"
          },
          {
            "name": "won",
            "type": "u32"
          },
          {
            "name": "completed",
            "type": "u32"
          },
          {
            "name": "missed",
            "type": "u32"
          },
          {
            "name": "results",
            "type": "u32"
          },
          {
            "name": "paidTotal",
            "type": "u64"
          },
          {
            "name": "payouts",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "creatorStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "applied"
          },
          {
            "name": "admitted"
          },
          {
            "name": "refused"
          },
          {
            "name": "revoked"
          }
        ]
      }
    },
    {
      "name": "member",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "key",
            "type": "pubkey"
          },
          {
            "name": "joined",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "payoutDecided",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "u32"
          },
          {
            "name": "milestone",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "outcome",
            "type": "u8"
          },
          {
            "name": "flags",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "phase",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "bidding"
          },
          {
            "name": "voting"
          },
          {
            "name": "running"
          },
          {
            "name": "completed"
          },
          {
            "name": "expired"
          },
          {
            "name": "rejected"
          },
          {
            "name": "noWinner"
          }
        ]
      }
    },
    {
      "name": "registry",
      "docs": [
        "Admitted creator names, for the lookalike check."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "names",
            "type": {
              "vec": "string"
            }
          }
        ]
      }
    },
    {
      "name": "startup",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "id",
            "type": "u32"
          },
          {
            "name": "founder",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "symbol",
            "type": "string"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "pitch",
            "type": "string"
          },
          {
            "name": "github",
            "docs": [
              "The founder's claimed GitHub login and repository (owner/name); the evidence indexer checks them."
            ],
            "type": "string"
          },
          {
            "name": "repo",
            "type": "string"
          },
          {
            "name": "constraints",
            "type": {
              "defined": {
                "name": "constraints"
              }
            }
          },
          {
            "name": "open",
            "docs": [
              "True once the supply is minted to the curve and the mint authority is gone."
            ],
            "type": "bool"
          },
          {
            "name": "created",
            "type": "i64"
          },
          {
            "name": "circulating",
            "docs": [
              "Raw token units sold from the curve."
            ],
            "type": "u64"
          },
          {
            "name": "reserve",
            "docs": [
              "Micro-USDC held by the curve's reserve vault for buy-backs."
            ],
            "type": "u64"
          },
          {
            "name": "volume",
            "type": "u64"
          },
          {
            "name": "trades",
            "type": "u64"
          },
          {
            "name": "buyers",
            "type": "u32"
          },
          {
            "name": "feesIn",
            "type": "u64"
          },
          {
            "name": "forfeited",
            "type": "u64"
          },
          {
            "name": "available",
            "docs": [
              "Free for new campaigns."
            ],
            "type": "u64"
          },
          {
            "name": "committed",
            "docs": [
              "Promised to funded campaigns, not yet paid."
            ],
            "type": "u64"
          },
          {
            "name": "paid",
            "type": "u64"
          },
          {
            "name": "bondsHeld",
            "docs": [
              "Bid bonds held in the treasury vault until reveal (not the startup's money)."
            ],
            "type": "u64"
          },
          {
            "name": "lastPayout",
            "type": "i64"
          },
          {
            "name": "recentPayouts",
            "type": {
              "array": [
                "i64",
                8
              ]
            }
          },
          {
            "name": "council",
            "docs": [
              "The holders' council: one holder, one vote."
            ],
            "type": {
              "vec": {
                "defined": {
                  "name": "member"
                }
              }
            }
          },
          {
            "name": "evidenceHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "evidenceUri",
            "type": "string"
          },
          {
            "name": "evidenceTs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserveBump",
            "type": "u8"
          },
          {
            "name": "treasuryBump",
            "type": "u8"
          },
          {
            "name": "supplyBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "trade",
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "trader",
            "type": "pubkey"
          },
          {
            "name": "ts",
            "type": "i64"
          },
          {
            "name": "tokens",
            "type": "u64"
          },
          {
            "name": "usdc",
            "docs": [
              "Micro-USDC paid (buy) or received (sell), fee excluded."
            ],
            "type": "u64"
          },
          {
            "name": "fee",
            "type": "u64"
          },
          {
            "name": "price",
            "docs": [
              "Micro-USDC per whole token after the trade."
            ],
            "type": "u64"
          },
          {
            "name": "campaign",
            "type": "u32"
          },
          {
            "name": "kind",
            "docs": [
              "0 buy, 1 sell."
            ],
            "type": "u8"
          },
          {
            "name": "pad",
            "type": {
              "array": [
                "u8",
                3
              ]
            }
          }
        ]
      }
    },
    {
      "name": "tradeRing",
      "docs": [
        "The last TRADE_RING trades of a startup, so the price chart is read from the chain."
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "startup",
            "type": "pubkey"
          },
          {
            "name": "head",
            "type": "u32"
          },
          {
            "name": "len",
            "type": "u32"
          },
          {
            "name": "trades",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "trade"
                  }
                },
                120
              ]
            }
          }
        ]
      }
    },
    {
      "name": "traded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "startup",
            "type": "pubkey"
          },
          {
            "name": "trader",
            "type": "pubkey"
          },
          {
            "name": "buy",
            "type": "bool"
          },
          {
            "name": "tokens",
            "type": "u64"
          },
          {
            "name": "usdc",
            "type": "u64"
          },
          {
            "name": "fee",
            "type": "u64"
          },
          {
            "name": "campaign",
            "type": "u32"
          }
        ]
      }
    }
  ]
};
