// The top of every purchase order letter. Used by BOTH the frontend and the backend.
// The Admin / Purchase section saves their own values on the "PO header" page (Setting "poHeader");
// these are only the starting values. Each PO form gets a copy that can be changed for that one PO.
export const PO_HEADER_DEFAULTS = {
  hdrGstin: '03AAAAI7790D1ZA',
  hdrHindi: 'भारतीय प्रौद्योगिकी संस्थान रोपड़',
  hdrEnglish: 'INDIAN INSTITUTE OF TECHNOLOGY ROPAR',
  hdrPlace: 'रूपनगर, पंजाब-140001 / Rupnagar, Punjab-140001',
  hdrContact: 'Ph. 01881-231287, 231288, 89; e-mail: purchase@iitrpr.ac.in, stores@iitrpr.ac.in',
};

export const PO_HEADER_LABELS = {
  hdrGstin: 'GSTIN',
  hdrHindi: 'Institute name (Hindi)',
  hdrEnglish: 'Institute name (English)',
  hdrPlace: 'Place line',
  hdrContact: 'Phone and email line',
};

// the value to print: the PO's own, else the saved header, else the starting value
export const headerValue = (key, po = {}, saved = {}) =>
  (po[key] !== undefined && String(po[key]).trim() !== '' ? po[key] : saved[key]) || PO_HEADER_DEFAULTS[key];
