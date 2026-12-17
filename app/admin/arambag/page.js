import AdminPortal from '../AdminPortal';

export const metadata = {
  title: 'Aaram Baug Admin | KSIJ Mumbai',
  robots: { index: false, follow: false },
};

export default function AaramBaugAdminPage() {
  return <AdminPortal venueHint="Aaram Baug" />;
}
