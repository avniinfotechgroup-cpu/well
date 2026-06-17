import React from 'react'
import { 
  View, 
  StyleSheet, 
  Platform,
  TouchableOpacity,
  Text
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'

const Card = ({ 
  children,
  style = {},
  onPress = null,
  variant = 'default', // 'default', 'elevated', 'outlined'
  borderColor = null,
  backgroundColor = null,
  padding = 16,
  margin = 8,
  disabled = false
}) => {
  const cardStyle = [
    styles.card,
    styles[variant],
    {
      padding,
      margin,
    },
    borderColor && styles[`border_${borderColor}`],
    backgroundColor && { backgroundColor },
    disabled && styles.disabled,
    style
  ]

  if (onPress) {
    return (
      <TouchableOpacity 
        style={cardStyle}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.7}
      >
        {children}
      </TouchableOpacity>
    )
  }

  return (
    <View style={cardStyle}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  default: {
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  elevated: {
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  outlined: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  border_blue: {
    borderLeftWidth: 4,
    borderLeftColor: '#2563EB',
  },
  border_green: {
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  border_red: {
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
  },
  border_amber: {
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  border_purple: {
    borderLeftWidth: 4,
    borderLeftColor: '#8B5CF6',
  },
  disabled: {
    opacity: 0.5,
  },
})

export default Card
