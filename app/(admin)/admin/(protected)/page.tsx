import { redirect } from 'next/navigation'

// Live Orders is the owner's home screen; the old dashboard is Overview
// (under More).
export default function AdminHome() {
  redirect('/admin/orders')
}
