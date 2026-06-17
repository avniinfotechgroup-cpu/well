import React from 'react'
import { 
  TouchableOpacity, 
  Text, 
  StyleSheet,
  View,
  ActivityIndicator,
  Platform
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'

const Button = ({
  label,
  onPress,
  variant = 'primary', // 'primary', 'secondary', 'danger', 'ghost'
  size = 'medium', // 'small', 'medium', 'large'
  icon = null,
  iconPosition = 'left', // 'left', 'right'
  disabled = false,
  loading = false,
  fullWidth = false,
  style = {},
  textStyle = {}
}) => {
  const buttonStyle = [
    styles.button,
    styles[`variant_${variant}`],
    styles[`size_${size}`],
    fullWidth && styles.fullWidth,
    disabled && styles.disabled,
    loading && styles.loading,
    style
  ]

  const textStyleArray = [
    styles.text,
    styles[`text_${variant}`],
    styles[`text_${size}`],
    textStyle
  ]

  return (
    <TouchableOpacity
      style={buttonStyle}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={disabled ? 1 : 0.7}
    >
      {loading ? (
        <ActivityIndicator 
          color={variant === 'primary' ? '#fff' : '#2563EB'} 
          size={size === 'small' ? 'small' : 'small'}
        />
      ) : (
        <View style={styles.contentContainer}>
          {icon && iconPosition === 'left' && (
            <Ionicons 
              name={icon} 
              size={size === 'small' ? 16 : size === 'medium' ? 18 : 20}
              color={variant === 'primary' ? '#fff' : '#2563EB'}
              style={styles.iconLeft}
            />
          )}
          <Text style={textStyleArray}>{label}</Text>
          {icon && iconPosition === 'right' && (
            <Ionicons 
              name={icon} 
              size={size === 'small' ? 16 : size === 'medium' ? 18 : 20}
              color={variant === 'primary' ? '#fff' : '#2563EB'}
              style={styles.iconRight}
            />
          )}
        </View>
      )}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  // Variants
  variant_primary: {
    backgroundColor: '#2563EB',
  },
  variant_secondary: {
    backgroundColor: '#E0E7FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  variant_danger: {
    backgroundColor: '#EF4444',
  },
  variant_ghost: {
    backgroundColor: 'transparent',
  },
  // Sizes
  size_small: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 32,
  },
  size_medium: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
  },
  size_large: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: 52,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  loading: {
    opacity: 0.7,
  },
  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // Text variants
  text: {
    fontWeight: '600',
    textAlign: 'center',
  },
  text_primary: {
    color: '#fff',
  },
  text_secondary: {
    color: '#2563EB',
  },
  text_danger: {
    color: '#fff',
  },
  text_ghost: {
    color: '#2563EB',
  },
  // Text sizes
  text_small: {
    fontSize: 12,
  },
  text_medium: {
    fontSize: 14,
  },
  text_large: {
    fontSize: 16,
  },
  // Icons
  iconLeft: {
    marginRight: 4,
  },
  iconRight: {
    marginLeft: 4,
  },
})

export default Button
