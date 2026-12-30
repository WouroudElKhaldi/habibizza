import { useRouter } from 'expo-router'
import { Room } from '../src/room/Room'
import { useApp } from '../src/state/app'
import { Page, Trouble } from '../src/ui/layout'

export default function Restaurant() {
  const { t, world, dispatch } = useApp(), router = useRouter(), { screen } = world.demo
  return (
    <Page title={t('In the restaurant', 'في المطعم')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} full>
      {screen === 'offline' || screen === 'error' ? <Trouble kind={screen} onRetry={() => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })} /> : <Room />}
    </Page>
  )
}
