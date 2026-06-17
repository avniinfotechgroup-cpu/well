import AsyncStorage from '@react-native-async-storage/async-storage'

const KEYS = {
  PENDING_WELLS: 'pending_wells',
  DRAFT_WELLS: 'draft_wells',
  CACHED_DATA: 'cached_data',
  SYNC_QUEUE: 'sync_queue'
}

class OfflineStorageService {
  // Save a well draft for offline editing
  async saveDraft(wellData) {
    try {
      const drafts = await this.getDrafts()
      const draftId = Date.now().toString()
      const draft = {
        id: draftId,
        ...wellData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDraft: true
      }
      
      drafts[draftId] = draft
      await AsyncStorage.setItem(KEYS.DRAFT_WELLS, JSON.stringify(drafts))
      return draftId
    } catch (error) {
      console.error('Error saving draft:', error)
      throw error
    }
  }

  // Get all drafts
  async getDrafts() {
    try {
      const draftsJson = await AsyncStorage.getItem(KEYS.DRAFT_WELLS)
      return draftsJson ? JSON.parse(draftsJson) : {}
    } catch (error) {
      console.error('Error getting drafts:', error)
      return {}
    }
  }

  // Delete a draft
  async deleteDraft(draftId) {
    try {
      const drafts = await this.getDrafts()
      delete drafts[draftId]
      await AsyncStorage.setItem(KEYS.DRAFT_WELLS, JSON.stringify(drafts))
    } catch (error) {
      console.error('Error deleting draft:', error)
      throw error
    }
  }

  // Save a well for offline submission (when network is unavailable)
  async savePendingWell(wellData, mediaData) {
    try {
      const pending = await this.getPendingWells()
      const pendingId = Date.now().toString()
      const pendingWell = {
        id: pendingId,
        wellData,
        mediaData,
        createdAt: new Date().toISOString(),
        status: 'pending_sync',
        retryCount: 0
      }
      
      pending[pendingId] = pendingWell
      await AsyncStorage.setItem(KEYS.PENDING_WELLS, JSON.stringify(pending))
      return pendingId
    } catch (error) {
      console.error('Error saving pending well:', error)
      throw error
    }
  }

  // Get all pending wells
  async getPendingWells() {
    try {
      const pendingJson = await AsyncStorage.getItem(KEYS.PENDING_WELLS)
      return pendingJson ? JSON.parse(pendingJson) : {}
    } catch (error) {
      console.error('Error getting pending wells:', error)
      return {}
    }
  }

  // Remove a pending well after successful sync
  async removePendingWell(pendingId) {
    try {
      const pending = await this.getPendingWells()
      delete pending[pendingId]
      await AsyncStorage.setItem(KEYS.PENDING_WELLS, JSON.stringify(pending))
    } catch (error) {
      console.error('Error removing pending well:', error)
      throw error
    }
  }

  // Cache API responses for offline access
  async cacheData(key, data, expiryMinutes = 60) {
    try {
      const cached = await this.getCachedData()
      const expiryTime = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString()
      
      cached[key] = {
        data,
        expiryTime,
        cachedAt: new Date().toISOString()
      }
      
      await AsyncStorage.setItem(KEYS.CACHED_DATA, JSON.stringify(cached))
    } catch (error) {
      console.error('Error caching data:', error)
    }
  }

  // Get cached data if not expired
  async getCachedData(key = null) {
    try {
      const cachedJson = await AsyncStorage.getItem(KEYS.CACHED_DATA)
      const cached = cachedJson ? JSON.parse(cachedJson) : {}
      
      if (key) {
        const item = cached[key]
        if (item && new Date(item.expiryTime) > new Date()) {
          return item.data
        }
        return null
      }
      
      return cached
    } catch (error) {
      console.error('Error getting cached data:', error)
      return key ? null : {}
    }
  }

  // Clear expired cache entries
  async clearExpiredCache() {
    try {
      const cached = await this.getCachedData()
      const now = new Date()
      const cleaned = {}
      
      Object.keys(cached).forEach(key => {
        if (new Date(cached[key].expiryTime) > now) {
          cleaned[key] = cached[key]
        }
      })
      
      await AsyncStorage.setItem(KEYS.CACHED_DATA, JSON.stringify(cleaned))
    } catch (error) {
      console.error('Error clearing expired cache:', error)
    }
  }

  // Add item to sync queue
  async addToSyncQueue(action, data) {
    try {
      const queue = await this.getSyncQueue()
      const queueItem = {
        id: Date.now().toString(),
        action,
        data,
        createdAt: new Date().toISOString(),
        retryCount: 0,
        maxRetries: 3
      }
      
      queue.push(queueItem)
      await AsyncStorage.setItem(KEYS.SYNC_QUEUE, JSON.stringify(queue))
    } catch (error) {
      console.error('Error adding to sync queue:', error)
    }
  }

  // Get sync queue
  async getSyncQueue() {
    try {
      const queueJson = await AsyncStorage.getItem(KEYS.SYNC_QUEUE)
      return queueJson ? JSON.parse(queueJson) : []
    } catch (error) {
      console.error('Error getting sync queue:', error)
      return []
    }
  }

  // Remove item from sync queue
  async removeFromSyncQueue(itemId) {
    try {
      const queue = await this.getSyncQueue()
      const filtered = queue.filter(item => item.id !== itemId)
      await AsyncStorage.setItem(KEYS.SYNC_QUEUE, JSON.stringify(filtered))
    } catch (error) {
      console.error('Error removing from sync queue:', error)
    }
  }

  // Clear all offline data
  async clearAllData() {
    try {
      await AsyncStorage.multiRemove([
        KEYS.PENDING_WELLS,
        KEYS.DRAFT_WELLS,
        KEYS.CACHED_DATA,
        KEYS.SYNC_QUEUE
      ])
    } catch (error) {
      console.error('Error clearing offline data:', error)
    }
  }

  // Get storage statistics
  async getStorageStats() {
    try {
      const [drafts, pending, cached, queue] = await Promise.all([
        this.getDrafts(),
        this.getPendingWells(),
        this.getCachedData(),
        this.getSyncQueue()
      ])

      return {
        drafts: Object.keys(drafts).length,
        pendingWells: Object.keys(pending).length,
        cachedItems: Object.keys(cached).length,
        queueItems: queue.length
      }
    } catch (error) {
      console.error('Error getting storage stats:', error)
      return { drafts: 0, pendingWells: 0, cachedItems: 0, queueItems: 0 }
    }
  }
}

export default new OfflineStorageService()