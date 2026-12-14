import { AdminScreen } from '../../../components/admin/AdminScreen';

/** /verwaltung/konten: Konten, Rollen, Gemeinschaftscode (nur Admins). */
export default function AccountsRoute() {
  return <AdminScreen tab="konten" />;
}
