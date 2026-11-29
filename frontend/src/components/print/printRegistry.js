import SPS101Layout from './layouts/SPS101Layout.jsx';

// Owner: Rahul. Maps a form's printLayout to a special official layout. Forms not listed use GenericPrint.
export const printRegistry = {
  'SPS-101': SPS101Layout,
  'SPS-101(R)': SPS101Layout,
};
