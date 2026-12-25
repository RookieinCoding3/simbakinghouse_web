import { redirect } from 'next/navigation'

// Today is the home screen: what to do next, then what to watch.
export default function AdminHome() {
  redirect('/admin/overview')
}
