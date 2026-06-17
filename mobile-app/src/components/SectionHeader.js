import React from 'react'
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'

const SectionHeader = ({ 
  title, 
  subtitle = null,
  rightAction = null,
  rightActionIcon = 'chevron-forward',
  onRightActionPress = null,
  divider = true,
  style = {}
}) => {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.content}>
        <View style={styles.textSection}>
          <Text style={styles.title}>{title}</Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>

        {(rightAction || onRightActionPress) && (
          <TouchableOpacity 
            style={styles.rightAction}
            onPress={onRightActionPress}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.rightActionText}>{rightAction}</Text>
            <Ionicons name={rightActionIcon} size={18} color="#2563EB" />
          </TouchableOpacity>
        )}
      </View>

      {divider && <View style={styles.divider} />}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#f8fafc',
  },
  content: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  textSection: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  rightAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rightActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563EB',
  },
  divider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginTop: 12,
  },
})

export default SectionHeader
