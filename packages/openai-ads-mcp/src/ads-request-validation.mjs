import { bulkJobIssue } from "./ads-bulk-validation.mjs";

const imageIssue = ({ image_url: address }) => {
  const url = new URL(address);

  return url.protocol !== "https:" || url.username || url.password
    ? "The image URL must be public HTTPS without embedded credentials."
    : null;
};

const feedIssue = ({ authentication_method: method, ssh_public_key: key }) => {
  if (method === "ssh_key" && !key) {
    return "SSH-key authentication requires ssh_public_key.";
  }

  return key?.includes("PRIVATE KEY") ? "Supply an SSH public key, never a private key." : null;
};

const memberIssue = ({ file_id: file, identifiers }) =>
  Boolean(file) === Boolean(identifiers?.length)
    ? "Provide either a file_id or nonempty inline identifiers."
    : null;

const audienceIssue = (body) => {
  const fileFields = ["filename", "mimetype", "file_size"];

  if (body.file_id && fileFields.some((key) => body[key] === undefined)) {
    return "File audience creation requires filename, mimetype and exact file_size.";
  }

  if (!body.file_id && fileFields.some((key) => body[key] !== undefined)) {
    return "File metadata requires a file_id.";
  }

  return null;
};

const bodyChecks = new Map([
  ["ads_upload_image_url", imageIssue],
  ["ads_configure_feed_sftp_access", feedIssue],
  ["ads_add_audience_members", memberIssue],
  ["ads_remove_audience_members", memberIssue],
  ["ads_create_audience", audienceIssue],
  ["ads_submit_bulk_job", bulkJobIssue],
]);

const emptyUpdate = (name, body) =>
  name.startsWith("ads_update_") && body && Object.keys(body).length === 0;

export const requestIssue = ({ name }, { body, query }) => {
  if (emptyUpdate(name, body)) {
    return "An update needs at least one changed field.";
  }

  if (query?.after && query?.before) {
    return "Select either forward or backward pagination, not both.";
  }

  return bodyChecks.get(name)?.(body) ?? null;
};
