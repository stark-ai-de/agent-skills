import { loadActiveSnapshotFacts } from "./contract-snapshots.mjs";
import { reviewCaseErrors } from "./openai-review-cases.mjs";
import { validateUrl } from "./openai-listing-url.mjs";

// ISO 3166-1 alpha-2 assignments. Intl.DisplayNames also accepts regions such
// as EU and returns "Unknown Region" for ZZ, so it cannot validate countries.

const ISO_3166_ALPHA_2 = new Set(
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  ),
);

const isMapping = (value) => value !== null && Object(value) === value && !Array.isArray(value);

const hasText = (value) =>
  Object(value) !== value && String(value) === value && value.trim().length > 0;

const textWithin = (value, limit) => hasText(value) && value.length <= limit;

const checkReview = (root, review, errors) => {
  if (!isMapping(review) || !isMapping(review.test_cases)) {
    errors.push("listing.mcpSubmission.review.test_cases must be a mapping");

    return;
  }

  errors.push(
    ...reviewCaseErrors(
      review.test_cases,
      loadActiveSnapshotFacts(root, "openaiSubmission").reviewCaseCounts,
    ),
  );

  if (![true, false].includes(review.commerce) || !hasText(review.commerce_description)) {
    errors.push("listing.mcpSubmission.review commerce fields are invalid");
  }

  validateUrl(review.demo_recording_url, "listing.mcpSubmission.review.demo_recording_url", errors);
};

const checkTranslation = (translations, errors) => {
  const german = translations?.["de-DE"];

  if (
    !isMapping(translations) ||
    !isMapping(german) ||
    !textWithin(german.subtitle, 30) ||
    !textWithin(german.description, 4000)
  ) {
    errors.push("listing.mcpSubmission.publication.translations.de-DE is invalid");
  }
};

const checkPublication = (publication, errors) => {
  if (!isMapping(publication)) {
    errors.push("listing.mcpSubmission.publication must be a mapping");

    return;
  }

  if (!hasText(publication.release_notes)) {
    errors.push("listing.mcpSubmission.publication.release_notes is required");
  }

  if (
    "countries" in publication &&
    (!Array.isArray(publication.countries) ||
      publication.countries.some((country) => !ISO_3166_ALPHA_2.has(country)))
  ) {
    errors.push("listing.mcpSubmission.publication.countries must contain ISO country codes");
  }

  checkTranslation(publication.translations, errors);
};

export const validateMcpSubmission = (root, submission, errors) => {
  if (submission === undefined) {
    return;
  }

  if (!isMapping(submission)) {
    errors.push("listing.mcpSubmission must be a mapping");

    return;
  }

  checkReview(root, submission.review, errors);
  checkPublication(submission.publication, errors);
};
