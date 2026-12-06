const adminPageSizes = [5, 10, 20, 50];
const catalogPageSizes = [6, 12, 24, 48];

function pageOptions(query, { defaultSize = 10, sizes = adminPageSizes } = {}) {
  const requestedSize = typeof query.perPage === "string" ? Number(query.perPage) : 0;
  const allowedSizes = sizes.includes(defaultSize) ? sizes : [...sizes, defaultSize].sort((a, b) => a - b);
  const limit = allowedSizes.includes(requestedSize) ? requestedSize : defaultSize;
  const requestedPage = typeof query.page === "string" && /^\d+$/.test(query.page) ? Number(query.page) : 1;
  return { query, limit, sizes: allowedSizes, requested: Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, requestedPage)) };
}

function paginationFor(totalRecord, { query, limit, sizes, requested }) {
  const totalPage = Math.ceil(totalRecord / limit);
  const page = Math.min(requested, totalPage || 1);
  const filters = Object.entries(query).filter(([name, value]) =>
    name !== "page" && name !== "perPage" && typeof value === "string");
  const link = number => "?" + new URLSearchParams([...filters, ["perPage", limit], ["page", number]]);
  const candidates = totalPage <= 7
    ? Array.from({ length: totalPage }, (_, index) => index + 1)
    : [...new Set([1, page - 1, page, page + 1, totalPage])]
      .filter(number => number >= 1 && number <= totalPage).sort((a, b) => a - b);
  const links = candidates.map((number, index) => ({
    number, href: link(number), gap: index > 0 && number - candidates[index - 1] > 1,
  }));
  return {
    skip: (page - 1) * limit, totalPage, totalRecord, page, limit, sizes, filters, links, link,
    canonicalLink: query.page !== undefined && query.page !== String(page) ? link(page) : null,
    previous: page > 1 ? link(page - 1) : null,
    next: page < totalPage ? link(page + 1) : null,
  };
}

async function paginate(model, find, query, options) {
  return paginationFor(await model.countDocuments(find), pageOptions(query, options));
}

module.exports = { pageOptions, paginationFor, paginate, catalogPageSizes };
