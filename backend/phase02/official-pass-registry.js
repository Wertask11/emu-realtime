'use strict';

// 公開情報と創業者申告の整理。創業者が一覧を確認するまで入場照会には使わない。
// paid_users はこの一覧に含めない。
function draftPassRegistry() {
  return {
    chainId: 137,
    founderConfirmed: false,
    admissionEnabled: false,
    rpc: 'existing POLYGON_RPC_URL or https://polygon-bor-rpc.publicnode.com',
    series: [
      {
        id: 'first',
        standard: 'erc721',
        contract: '0xC333F84fd2FD86760e7dC5a288b7a9D4128F2Dab',
        contractName: 'HEXA NFT MATIC',
        tokenIds: null,
        tokenIdNote: 'Lazy mint. Token ID is assigned at purchase and is not a fixed list.',
        custody: 'hexa',
        holderWalletProvesOwnership: false
      },
      {
        id: 'second',
        standard: 'erc1155',
        contract: '0x20a32466e6d9c43d73c569b8a934e6622d89c2db',
        tokenIds: null,
        reportedTokenIds: Array.from({ length: 20 }, (_, index) => index + 1),
        tokenIdNote: 'UI lists 20 names as ids 1-20. On-chain ids are not confirmed.',
        custody: 'unconfirmed',
        holderWalletProvesOwnership: false
      },
      {
        id: 'third',
        name: 'Duo Soles',
        standard: 'erc721',
        chainId: 137,
        contract: null,
        tokenIds: null,
        priceJpy: 3000,
        saleEndsAt: '2026-12-19T23:30:00+09:00',
        reportedBuyers: 0,
        mint: 'lazy',
        custody: 'hexa',
        holderWalletProvesOwnership: false,
        unissuedIsExpected: true,
        tokenIdNote: 'On sale at HEXA. No buyer yet, so contract and token id stay unset. Unissued is not a defect.'
      },
      {
        id: 'limited',
        standard: null,
        contract: null,
        tokenIds: null,
        custody: 'hexa-unlisted',
        holderWalletProvesOwnership: false
      }
    ]
  };
}

module.exports = { draftPassRegistry };
