/**
 * Posts Service — calls ML service /posts/:ticker
 */

const axios = require("axios");
const { ML_URL } = require("./mlConfig");

async function getAuthorityPosts(ticker, maxResults = 30) {
  try {
    const resp = await axios.get(`${ML_URL}/posts/${ticker}`, {
      params: { max_results: maxResults },
      timeout: 25000,
    });
    return resp.data;
  } catch (err) {
    console.error(`[PostsService] ML service error for ${ticker}:`, err.message);
    const wrapped = new Error(err.response?.data?.detail || `Failed to fetch posts for ${ticker}: ${err.message}`);
    wrapped.statusCode = err.response?.status || 502;
    throw wrapped;
  }
}

module.exports = { getAuthorityPosts };
