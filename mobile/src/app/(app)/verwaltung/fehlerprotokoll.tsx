import { AdminScreen } from '../../../components/admin/AdminScreen';

/** /verwaltung/fehlerprotokoll: technische Fehler aus den Apps (nur Admins). */
export default function ErrorLogRoute() {
  return <AdminScreen tab="fehlerprotokoll" />;
}
