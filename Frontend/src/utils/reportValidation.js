export const MIN_TEXT = 5;
export const MAX_TEXT = 5000;
export const MAX_LOCATION = 300;

// Mirrors the server's rules (Backend validators/publicComplaint.js) so
// mistakes are caught before a round trip. The server stays the authority.
export const validateReport = ({ text, location }) => {
  const errors = {};
  const length = text.trim().length;
  if (length < MIN_TEXT) errors.text = `Please write at least ${MIN_TEXT} characters about what happened.`;
  else if (length > MAX_TEXT) errors.text = `Please keep it under ${MAX_TEXT} characters (now ${length}).`;
  if (location.trim().length > MAX_LOCATION) errors.location = `Location can be at most ${MAX_LOCATION} characters.`;
  return errors;
};
