import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { Workspace } from './components/Workspace'
import { SignIn } from './components/SignIn'
import { FullScreenSpinner } from './components/Spinner'
import { accountFromUser } from './lib/account'
import { localBackend } from './lib/storage/local'
import { createSupabaseBackend, supabase } from './lib/storage/supabase'
import { StoreProvider } from './state/store'

/*
  Entry point. If Supabase settings are present we use the hosted database
  (and ask you to sign in). Otherwise everything is saved in this browser.
*/
export default function App() {
  return supabase ? <HostedApp /> : <StoreProvider backend={localBackend}><Workspace /></StoreProvider>
}

function HostedApp() {
  const client = supabase!
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    client.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = client.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [client])

  const backend = useMemo(() => createSupabaseBackend(client), [client])
  const userId = session?.user.id
  const user = session?.user
  const account = useMemo(() => (user ? accountFromUser(client, user) : undefined), [client, user])

  if (session === undefined) return <FullScreenSpinner />
  if (!session) return <SignIn client={client} />
  return (
    <StoreProvider key={userId} backend={backend}>
      <Workspace account={account} />
    </StoreProvider>
  )
}
