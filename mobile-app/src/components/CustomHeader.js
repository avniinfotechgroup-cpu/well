import React, { useState } from 'react'
import { 
  View, 
  Text, 
  TouchableOpacity, 
  Image, 
  StyleSheet, 
  Dimensions,
  Platform,
  Alert,
  StatusBar,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../contexts/AuthContext'
import { spacing } from '../theme'

const { width: screenWidth } = Dimensions.get('window')

const WaveDesign = () => {
  return (
    <View style={styles.waveContainer}>
      {/* Wave line 1 - More opaque */}
      <View style={[
        styles.waveLine,
        {
          height: 3,
          marginBottom: 2,
          marginHorizontal: screenWidth * 0.1,
          opacity: 0.15,
          borderRadius: 2,
        }
      ]} />
      {/* Wave line 2 - Less opaque */}
      <View style={[
        styles.waveLine,
        {
          height: 2,
          marginHorizontal: screenWidth * 0.15,
          opacity: 0.08,
          borderRadius: 1,
        }
      ]} />
    </View>
  )
}

const CustomHeader = ({ 
  title, 
  showBack = false, 
  onBackPress, 
  showLogout = false,
  navigation,
  subtitle = null
}) => {
  const { logout } = useAuth()
  const [logoutPressed, setLogoutPressed] = useState(false)
  const insets = useSafeAreaInsets()

  // Actual status-bar height — never show content behind it
  const statusBarHeight = insets.top > 0
    ? insets.top
    : Platform.OS === 'android'
      ? (StatusBar.currentHeight ?? 24)
      : 20

  const handleLogout = async () => {
    setLogoutPressed(true)
    try {
      Alert.alert('Logout', 'Are you sure you want to logout?', [
        { text: 'Cancel', onPress: () => setLogoutPressed(false), style: 'cancel' },
        {
          text: 'Logout',
          onPress: async () => {
            await logout()
            setLogoutPressed(false)
          },
          style: 'destructive'
        }
      ])
    } catch (error) {
      console.error('Logout error:', error)
      setLogoutPressed(false)
    }
  }

  // Logo sizing — big enough for text to be clearly legible
  const isSmallScreen = screenWidth < 370
  const isMediumScreen = screenWidth < 410

  const logoSize = isSmallScreen
    ? { height: 56, width: 148 }
    : isMediumScreen
      ? { height: 44, width: 164 }
      : { height: 48, width: 180 }

  return (
    // wrapper uses the top gradient colour so the status-bar area
    // seamlessly blends with the header (no white flash on Android)
    <View style={[styles.wrapper, { paddingTop: statusBarHeight }]}>
      {/* Gradient fills the whole wrapper including the status-bar area */}
      <LinearGradient
        colors={['#1E3A8A', '#2563EB', '#3B82F6']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      {/* Actual header content — sits BELOW status bar */}
      <View style={styles.contentContainer}>
        {/* Logo Strip — logos centred, back on left, logout on right */}
        <View style={styles.logoStripContainer}>
          <View style={styles.logoStrip}>

            {/* Left: back button only when needed */}
            {showBack && (
              <TouchableOpacity
                style={styles.backBtn}
                onPress={onBackPress || (() => navigation?.goBack())}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={22} color="#1E3A8A" />
              </TouchableOpacity>
            )}

            {/* MoHUA logo — flush left */}
            <Image
              source={require('../../assets/logos/mohua.png')}
              style={[styles.ministryLogo, { height: logoSize.height * 0.8, width: logoSize.width * 0.7, marginLeft: 0, marginRight: 8 }]}
              resizeMode="contain"
            />
            {/* Anuvadini logo — right of MoHUA */}
            <Image
              source={require('../../assets/logos/anuvadini.png')}
              style={[styles.logo, logoSize]}
              resizeMode="contain"
            />
            {/* Spacer pushes logout to right */}
            <View style={{ flex: 1 }} />

            {/* Right: logout button slot */}
            <View style={styles.logoutSlot}>
              {showLogout && (
                <TouchableOpacity
                  onPress={handleLogout}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}
                  style={logoutPressed ? styles.logoutButtonPressed : null}
                >
                  <Ionicons name="log-out-outline" size={22} color="#EF4444" />
                </TouchableOpacity>
              )}
            </View>

          </View>
        </View>

        {/* No wave — removed to keep header compact */}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    // Background matches the gradient start colour so the
    // area behind the status bar is the same blue (no white bar)
    backgroundColor: '#1E3A8A',
    ...Platform.select({
      ios: {
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.30,
        shadowRadius: 10,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  contentContainer: {
    // No extra paddingTop needed — wrapper already has statusBarHeight
    paddingBottom: 0,
  },
  waveContainer: {
    width: '100%',
    height: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 2,
  },
  waveLine: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  // Logo Strip Styling
  logoStripContainer: {
    paddingHorizontal: spacing.md,
    paddingTop: 4,
    paddingBottom: 6,
  },
  logoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  backBtn: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  logoutSlot: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logosCenter: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  logo: {
    // Dynamic sizing handled in component
  },
  logoutButtonPressed: {
    opacity: 0.4,
  },
  // Title Content with Icon
  titleContent: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(255, 255, 255, 0.3)',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  titleTextSection: {
    flex: 1,
  },
  title: {
    fontWeight: '600',
    color: '#fff',
    textAlign: 'left',
    letterSpacing: 0.2,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'Roboto',
    lineHeight: 26,
    // Text glow effect (subtle)
    ...Platform.select({
      ios: {
        textShadowColor: 'rgba(255, 255, 255, 0.3)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
      },
    }),
  },
  subtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.75)',
    marginTop: spacing.sm,
    textAlign: 'left',
    fontWeight: '400',
  },
  ministryLogo: {
    // Will be sized inline for flexibility
    alignSelf: 'center',
  },
})

export default CustomHeader