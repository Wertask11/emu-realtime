'use strict';

// Founder decisions, not a live listing feed. No item here authorizes admission.
function passCatalog() {
  const collection = 'https://opensea.io/collection/school-parkemuoffisialnft';
  const series = [
    ['first', 5, 2000, 'reported_listings', ['oAaQng0A','ar3Pq0nR','KrDXO2yr','aR276yPY','KAqWagkR']
      .map(id => 'https://nft.hexanft.com/nft/issue/' + id)],
    ['second', 19, 2000, 'sale_method_pending', []],
    ['third', 15, 3000, 'listing_unverified', []],
    ['limited', 5, 10000, 'listing_unverified', []],
  ];
  return series.map(([id, reportedQuantity, priceJPY, listingStatus, externalListings]) => ({
    id, reportedQuantity, priceJPY, listingStatus, externalListings,
    referenceURL: id === 'second' ? collection : 'https://nft.hexanft.com/users/N2IgWc7ul2vOsQ',
    decisionDate: '2026-12-13', liveQuantity: null, stockCheckedAt: null, directSaleEnabled: false,
  }));
}

module.exports = { passCatalog };
