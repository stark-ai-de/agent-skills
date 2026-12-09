import { visitJsonEvidence, visitRecordStreams } from "./legacy-evidence-records.mjs";
import { jsonValueStringTokens } from "./legacy-evidence-tokens.mjs";
import { stripRepeatedLineWrappers } from "./legacy-evidence-wrappers.mjs";
import { canonicalEvidenceText } from "./legacy-lineage-normalization.mjs";
import { fingerprintOccurrenceCountInForms } from "./legacy-lineage-visible-evidence.mjs";
import {
  decodeCommonMarkCharacterReferences,
  unrecognizedNamedReferences,
} from "./legacy-markdown-entities.mjs";

const addEvidenceVariants = function addEvidenceVariants(forms, value) {
  const raw = String(value);

  for (const candidate of new Set([raw, stripRepeatedLineWrappers(raw)])) {
    for (const representation of new Set([
      candidate,
      decodeCommonMarkCharacterReferences(candidate),
    ])) {
      const literal = canonicalEvidenceText(representation);
      const semantic = canonicalEvidenceText(representation, { semantic: true });

      if (literal) {
        forms.add(literal);
      }

      if (semantic) {
        forms.add(semantic);
      }
    }
  }
};

export const normalizeStructuredEvidencePart = (value, { decodeReferences, semantic }) =>
  canonicalEvidenceText(decodeReferences ? decodeCommonMarkCharacterReferences(value) : value, {
    semantic,
  });

export const decodedStructuredExtraCount = function decodedStructuredExtraCount(
  tokens,
  fingerprint,
) {
  let extra = 0;

  for (const token of tokens) {
    const encodedForms = new Set();
    const decodedForms = new Set();
    addEvidenceVariants(encodedForms, token.encoded);
    addEvidenceVariants(decodedForms, token.decoded);
    extra += Math.max(
      0,
      fingerprintOccurrenceCountInForms([...decodedForms], fingerprint) -
        fingerprintOccurrenceCountInForms([...encodedForms], fingerprint),
    );
  }

  return extra;
};

const collectJsonLines = function collectJsonLines(
  raw,
  visitors,
  stringTokens,
  parsedWholeDocument,
) {
  const jsonLineRecords = [];

  for (const line of raw.split(/\r?\n/u)) {
    if (!line.trim()) {
      continue;
    }

    try {
      const record = JSON.parse(line);
      jsonLineRecords.push(record);
      visitJsonEvidence(record, visitors);

      if (!parsedWholeDocument) {
        stringTokens.push(...jsonValueStringTokens(line));
      }
    } catch {
      // Metadata or prose lines do not invalidate independently valid JSONL records.
    }
  }

  return jsonLineRecords;
};

export const analyzeEvidence = function analyzeEvidence(value) {
  const raw = value.toString("utf-8");
  const forms = new Set();
  const streams = new Map();

  const visitors = {
    text: (part) => addEvidenceVariants(forms, part),
    stream: (parts) => {
      addEvidenceVariants(forms, parts.join("\n"));
      addEvidenceVariants(forms, parts.join(""));

      if (parts.length >= 2) {
        streams.set(JSON.stringify(parts), parts.map(String));
      }
    },
  };

  let stringTokens = [];
  let parsedWholeDocument = false;
  addEvidenceVariants(forms, raw);

  try {
    visitJsonEvidence(JSON.parse(raw), visitors);
    stringTokens = jsonValueStringTokens(raw);
    parsedWholeDocument = true;
  } catch {
    // Non-JSON runtime files retain raw and wrapper-normalized evidence forms.
  }

  const jsonLineRecords = collectJsonLines(raw, visitors, stringTokens, parsedWholeDocument);

  if (jsonLineRecords.length > 0) {
    visitRecordStreams(jsonLineRecords, visitors.stream);
  }

  const decodedTokenStream = stringTokens.map((token) => token.decoded);
  visitors.stream(decodedTokenStream);

  return {
    forms: [...forms].filter(Boolean),
    raw,
    streams,
    stringTokens,
    unrecognizedNamedReferences: unrecognizedNamedReferences(raw),
  };
};

export const evidenceForms = function evidenceForms(value) {
  return analyzeEvidence(value).forms;
};
