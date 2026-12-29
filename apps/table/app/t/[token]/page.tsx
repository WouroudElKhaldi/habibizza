import { TablePage } from '../../../src/TablePage'
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <TablePage token={decodeURIComponent(token)} />
}
