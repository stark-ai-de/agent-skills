import assert from "node:assert/strict";

export const assertFocusListing = (plugin, readme) => {
  const site = "https://stark-ai-de.github.io/agent-skills";
  const website = `${site}/plugins/stark-ai-focus/`;
  const listing = plugin.extensions["com.openai"].interface;

  assert.equal(listing.displayName, "stark AI Focus");
  assert.equal(plugin.homepage, website);
  assert.equal(plugin.repository, "https://github.com/stark-ai-de/agent-skills");
  assert.equal(listing.websiteURL, website);
  assert.equal(listing.supportURL, `${site}/support/#focus`);
  assert.equal(listing.privacyPolicyURL, `${site}/privacy/#focus`);
  assert.equal(listing.termsOfServiceURL, `${site}/terms/#focus`);
  assert.ok(readme.toString().includes(website));
};
