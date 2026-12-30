import { IBMPlexSansArabic_400Regular, IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic'
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono'
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, type ReactElement } from 'react'
import { Appearance, Platform, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { tokens } from '@hbz/tokens'
import { dirOf } from '@hbz/shared'
import { DemoPanel } from '../src/me/DemoPanel'
import { AppProvider, useApp } from '../src/state/app'
import { UiProvider } from '../src/state/ui'
import { OverHost, SnackBar } from '../src/ui/layout'
import { direction } from '../src/motion/dir'
import { useFrame } from '../src/ui/frame'
import { PageIn } from '../src/ui/PageIn'
import { fetchAllArt } from '../src/pizza/art'
import { useColors, useTheme } from '../src/ui/theme'

// On the web index.html already painted the right colour, light or dark.
const blank = <View style={{ flex: 1, ...(Platform.OS === 'web' ? {} : { backgroundColor: Appearance.getColorScheme() === 'dark' ? tokens.dark.bg : tokens.color.bg }) }} />
/** On the web a "hidden" box can still be scrolled by the browser when it looks for a focused field; a clipped one cannot. */
const clip = (Platform.OS === 'web' ? 'clip' : 'hidden') as 'hidden'
export default function Root() {
  const [ready, failed] = useFonts({
    'Jakarta-400': PlusJakartaSans_400Regular, 'Jakarta-500': PlusJakartaSans_500Medium, 'Jakarta-700': PlusJakartaSans_700Bold, 'Jakarta-800': PlusJakartaSans_800ExtraBold,
    'PlexArabic-400': IBMPlexSansArabic_400Regular, 'PlexArabic-700': IBMPlexSansArabic_700Bold, 'Mono-400': JetBrainsMono_400Regular, 'Mono-700': JetBrainsMono_700Bold,
  })
  if (!ready && !failed) return blank
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><AppProvider waiting={blank}><UiProvider><Shell /></UiProvider></AppProvider></SafeAreaProvider></GestureHandlerRootView>
}
function Shell() {
  const { lang } = useApp(), c = useColors(), theme = useTheme(), { width } = useFrame()
  useEffect(() => { const id = setTimeout(fetchAllArt, 1000); return () => clearTimeout(id) }, [])
  useEffect(() => { if (Platform.OS === 'web') { document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = theme; document.body.style.backgroundColor = c.bg } }, [theme, c.bg])
  useEffect(() => { if (Platform.OS === 'web') { document.documentElement.lang = lang; document.documentElement.dir = dirOf(lang) } }, [lang])
  return (
    <View {...direction(dirOf(lang), { flex: 1, backgroundColor: c.peach, alignItems: 'center' })}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {/* A phone on its side and a very wide window show the app in the middle. */}
      <View style={{ flex: 1, width: '100%', maxWidth: width, overflow: clip, backgroundColor: c.bg }}>
        {/* The phone has its own page animation; a browser has none. */}
        <Stack {...(Platform.OS === 'web' ? { screenLayout: ({ children }: { children: ReactElement }) => <PageIn>{children}</PageIn> } : {})} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg, ...(Platform.OS === 'web' ? {} : { direction: dirOf(lang) }) } }} />
        <OverHost />
        <DemoPanel />
        <SnackBar />
      </View>
    </View>
  )
}
