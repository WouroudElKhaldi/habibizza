import { Tabs } from 'expo-router/js-tabs'
import { View } from 'react-native'
import { Dock, type TabName } from '../../src/menu/Dock'
import { GrowLayer } from '../../src/menu/Grow'
import { PageIn } from '../../src/ui/PageIn'
import { OrderSheet } from '../../src/order/OrderSheet'
import { s, useColors } from '../../src/ui/theme'

/** Where each page stands from start to end; it decides from which side the next one comes. */
const places: Record<string, number> = { index: 0, menu: 1, search: 1.2, pizzas: 1.4, pizza: 1.6, orders: 2, me: 3 }
export default function TabsLayout() {
  const c = useColors()
  return (
    <View style={s.fill}>
      <Tabs backBehavior="history" screenLayout={({ route, children }) => <PageIn at={places[route.name] ?? 1.5}>{children}</PageIn>} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }} tabBar={({ state, navigateToTab }) => <Dock tab={(state.routes[state.index]?.name ?? 'index') as TabName} go={(name) => { const r = state.routes.find((x) => x.name === name); if (r) navigateToTab(r.key) }} />}>
        <Tabs.Screen name="index" /><Tabs.Screen name="menu" /><Tabs.Screen name="orders" /><Tabs.Screen name="me" /><Tabs.Screen name="search" /><Tabs.Screen name="pizza" /><Tabs.Screen name="pizzas" />
      </Tabs>
      <GrowLayer />
      <OrderSheet />
    </View>
  )
}
