const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { FILE_CONSTRAINTS } = require('../utils/constants');

class StorageService {
  constructor() {
    this.storageProvider = process.env.STORAGE_PROVIDER || 'LOCAL';
    this.initializeStorage();
  }

  /**
   * Initialize storage based on provider
   */
  initializeStorage() {
    switch (this.storageProvider) {
      case 'S3':
        this.initializeS3();
        break;
      case 'AZURE':
        this.initializeAzure();
        break;
      default:
        this.initializeLocal();
    }
  }

  /**
   * Initialize AWS S3 storage
   */
  initializeS3() {
    try {
      // Dynamically import AWS SDK only when needed
      this.AWS = require('aws-sdk');
      
      this.s3 = new this.AWS.S3({
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        region: process.env.AWS_REGION || 'ap-south-1'
      });
      
      this.bucket = process.env.AWS_S3_BUCKET;
      console.log('✅ AWS S3 storage initialized');
    } catch (error) {
      console.error('❌ Failed to initialize S3:', error.message);
      console.log('📝 Falling back to local storage');
      this.storageProvider = 'LOCAL';
      this.initializeLocal();
    }
  }

  /**
   * Initialize Azure Blob Storage
   */
  initializeAzure() {
    try {
      // Dynamically import Azure SDK only when needed
      const { BlobServiceClient } = require('@azure/storage-blob');
      
      const connectionString = `DefaultEndpointsProtocol=https;AccountName=${process.env.AZURE_STORAGE_ACCOUNT};AccountKey=${process.env.AZURE_STORAGE_KEY};EndpointSuffix=core.windows.net`;
      
      this.blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
      this.containerName = process.env.AZURE_CONTAINER || 'mohua-wells-media';
      
      console.log('✅ Azure Blob Storage initialized');
    } catch (error) {
      console.error('❌ Failed to initialize Azure:', error.message);
      console.log('📝 Falling back to local storage');
      this.storageProvider = 'LOCAL';
      this.initializeLocal();
    }
  }

  /**
   * Initialize local file storage
   */
  initializeLocal() {
    this.uploadDir = path.join(process.cwd(), 'uploads');
    this.ensureUploadDirectory();
    console.log('✅ Local file storage initialized');
  }

  /**
   * Ensure upload directory exists
   */
  async ensureUploadDirectory() {
    try {
      await fs.access(this.uploadDir);
    } catch (error) {
      await fs.mkdir(this.uploadDir, { recursive: true });
      await fs.mkdir(path.join(this.uploadDir, 'images'), { recursive: true });
      await fs.mkdir(path.join(this.uploadDir, 'videos'), { recursive: true });
    }
  }

  /**
   * Get multer configuration for file uploads
   * @returns {Object} Multer configuration
   */
  getMulterConfig() {
    const storage = multer.memoryStorage(); // Use memory storage for cloud uploads

    const fileFilter = (req, file, cb) => {
      const isImage = FILE_CONSTRAINTS.ALLOWED_IMAGE_TYPES.includes(file.mimetype);
      const isVideo = FILE_CONSTRAINTS.ALLOWED_VIDEO_TYPES.includes(file.mimetype);

      if (isImage || isVideo) {
        cb(null, true);
      } else {
        cb(new Error(`Invalid file type: ${file.mimetype}`), false);
      }
    };

    return multer({
      storage,
      fileFilter,
      limits: {
        fileSize: FILE_CONSTRAINTS.MAX_FILE_SIZE,
        files: FILE_CONSTRAINTS.MAX_FILES_PER_UPLOAD
      }
    });
  }

  /**
   * Upload file to configured storage
   * @param {Object} file - Multer file object
   * @param {String} folder - Storage folder
   * @param {Object} metadata - Additional metadata
   * @returns {String} File URL
   */
  async uploadFile(file, folder = 'general', metadata = {}) {
    try {
      const fileName = this.generateFileName(file);
      const filePath = `${folder}/${fileName}`;

      switch (this.storageProvider) {
        case 'S3':
          return await this.uploadToS3(file, filePath, metadata);
        case 'AZURE':
          return await this.uploadToAzure(file, filePath, metadata);
        default:
          return await this.uploadToLocal(file, folder, fileName);
      }
    } catch (error) {
      console.error('File upload error:', error);
      throw error;
    }
  }

  /**
   * Upload file to AWS S3
   * @param {Object} file - File object
   * @param {String} filePath - S3 key path
   * @param {Object} metadata - Metadata
   * @returns {String} S3 URL
   */
  async uploadToS3(file, filePath, metadata) {
    const uploadStartTime = Date.now();
    console.log(`[TIMER] S3 upload starting for ${filePath} (size: ${(file.buffer.length / 1024).toFixed(2)}KB)`);
    
    const params = {
      Bucket: this.bucket,
      Key: filePath,
      Body: file.buffer,
      ContentType: file.mimetype,
      Metadata: {
        originalName: file.originalname,
        uploadedAt: new Date().toISOString(),
        ...metadata
      }
    };

    const result = await this.s3.upload(params).promise();
    const uploadTime = Date.now() - uploadStartTime;
    console.log(`[TIMER] S3 upload completed in ${uploadTime}ms for ${filePath}`);
    
    return result.Location;
  }

  /**
   * Upload file to Azure Blob Storage
   * @param {Object} file - File object
   * @param {String} filePath - Blob path
   * @param {Object} metadata - Metadata
   * @returns {String} Azure URL
   */
  async uploadToAzure(file, filePath, metadata) {
    const uploadStartTime = Date.now();
    console.log(`[TIMER] Azure upload starting for ${filePath} (size: ${(file.buffer.length / 1024).toFixed(2)}KB)`);
    
    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    
    // Ensure container exists
    await containerClient.createIfNotExists({
      access: 'blob'
    });

    const blockBlobClient = containerClient.getBlockBlobClient(filePath);
    
    const uploadOptions = {
      blobHTTPHeaders: {
        blobContentType: file.mimetype
      },
      metadata: {
        originalName: file.originalname,
        uploadedAt: new Date().toISOString(),
        ...metadata
      }
    };
    
    await blockBlobClient.upload(file.buffer, file.buffer.length, uploadOptions);
    const uploadTime = Date.now() - uploadStartTime;
    console.log(`[TIMER] Azure upload completed in ${uploadTime}ms for ${filePath}`);
    
    return blockBlobClient.url;
  }

  /**
   * Upload file to local storage
   * @param {Object} file - File object
   * @param {String} folder - Local folder
   * @param {String} fileName - File name
   * @returns {String} Local file URL
   */
  async uploadToLocal(file, folder, fileName) {
    const uploadStartTime = Date.now();
    console.log(`[TIMER] Local upload starting for ${folder}/${fileName} (size: ${(file.buffer.length / 1024).toFixed(2)}KB)`);
    
    const folderPath = path.join(this.uploadDir, folder);
    await fs.mkdir(folderPath, { recursive: true });
    
    const filePath = path.join(folderPath, fileName);
    await fs.writeFile(filePath, file.buffer);
    
    const uploadTime = Date.now() - uploadStartTime;
    console.log(`[TIMER] Local upload completed in ${uploadTime}ms for ${folder}/${fileName}`);
    
    // Return relative URL for serving
    return `/uploads/${folder}/${fileName}`;
  }

  /**
   * Generate unique file name
   * @param {Object} file - File object
   * @returns {String} Generated file name
   */
  generateFileName(file) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const extension = path.extname(file.originalname);
    return `${timestamp}-${random}${extension}`;
  }

  /**
   * Delete file from storage
   * @param {String} fileUrl - File URL to delete
   * @returns {Boolean} Success
   */
  async deleteFile(fileUrl) {
    try {
      switch (this.storageProvider) {
        case 'S3':
          return await this.deleteFromS3(fileUrl);
        case 'AZURE':
          return await this.deleteFromAzure(fileUrl);
        default:
          return await this.deleteFromLocal(fileUrl);
      }
    } catch (error) {
      console.error('File deletion error:', error);
      return false;
    }
  }

  /**
   * Delete file from S3
   * @param {String} fileUrl - S3 URL
   * @returns {Boolean} Success
   */
  async deleteFromS3(fileUrl) {
    const key = this.extractS3KeyFromUrl(fileUrl);
    if (!key) return false;

    const params = {
      Bucket: this.bucket,
      Key: key
    };

    await this.s3.deleteObject(params).promise();
    return true;
  }

  /**
   * Delete file from Azure
   * @param {String} fileUrl - Azure URL
   * @returns {Boolean} Success
   */
  async deleteFromAzure(fileUrl) {
    const blobName = this.extractAzureBlobNameFromUrl(fileUrl);
    if (!blobName) return false;

    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    
    await blockBlobClient.delete();
    return true;
  }

  /**
   * Delete file from local storage
   * @param {String} fileUrl - Local file URL
   * @returns {Boolean} Success
   */
  async deleteFromLocal(fileUrl) {
    const filePath = path.join(process.cwd(), fileUrl);
    try {
      await fs.unlink(filePath);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Extract S3 key from URL
   * @param {String} url - S3 URL
   * @returns {String} S3 key
   */
  extractS3KeyFromUrl(url) {
    try {
      const urlParts = new URL(url);
      return urlParts.pathname.substring(1); // Remove leading slash
    } catch (error) {
      return null;
    }
  }

  /**
   * Extract Azure blob name from URL
   * @param {String} url - Azure URL
   * @returns {String} Blob name
   */
  extractAzureBlobNameFromUrl(url) {
    try {
      const urlParts = new URL(url);
      const pathParts = urlParts.pathname.split('/');
      return pathParts.slice(2).join('/'); // Remove container name
    } catch (error) {
      return null;
    }
  }

  /**
   * Get file metadata
   * @param {String} fileUrl - File URL
   * @returns {Object} File metadata
   */
  async getFileMetadata(fileUrl) {
    try {
      switch (this.storageProvider) {
        case 'S3':
          return await this.getS3Metadata(fileUrl);
        case 'AZURE':
          return await this.getAzureMetadata(fileUrl);
        default:
          return await this.getLocalMetadata(fileUrl);
      }
    } catch (error) {
      console.error('Get metadata error:', error);
      return null;
    }
  }

  /**
   * Get S3 file metadata
   * @param {String} fileUrl - S3 URL
   * @returns {Object} Metadata
   */
  async getS3Metadata(fileUrl) {
    const key = this.extractS3KeyFromUrl(fileUrl);
    if (!key) return null;

    const params = {
      Bucket: this.bucket,
      Key: key
    };

    const result = await this.s3.headObject(params).promise();
    return {
      size: result.ContentLength,
      lastModified: result.LastModified,
      contentType: result.ContentType,
      metadata: result.Metadata
    };
  }

  /**
   * Get Azure file metadata
   * @param {String} fileUrl - Azure URL
   * @returns {Object} Metadata
   */
  async getAzureMetadata(fileUrl) {
    const blobName = this.extractAzureBlobNameFromUrl(fileUrl);
    if (!blobName) return null;

    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    
    const properties = await blockBlobClient.getProperties();
    return {
      size: properties.contentLength,
      lastModified: properties.lastModified,
      contentType: properties.contentType,
      metadata: properties.metadata
    };
  }

  /**
   * Get local file metadata
   * @param {String} fileUrl - Local file URL
   * @returns {Object} Metadata
   */
  async getLocalMetadata(fileUrl) {
    const filePath = path.join(process.cwd(), fileUrl);
    try {
      const stats = await fs.stat(filePath);
      return {
        size: stats.size,
        lastModified: stats.mtime,
        contentType: this.getMimeTypeFromExtension(path.extname(filePath))
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Get MIME type from file extension
   * @param {String} extension - File extension
   * @returns {String} MIME type
   */
  getMimeTypeFromExtension(extension) {
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.mp4': 'video/mp4',
      '.mpeg': 'video/mpeg',
      '.mov': 'video/quicktime'
    };
    return mimeTypes[extension.toLowerCase()] || 'application/octet-stream';
  }

  /**
   * Get storage provider info
   * @returns {Object} Provider information
   */
  getProviderInfo() {
    return {
      provider: this.storageProvider,
      bucket: this.bucket || this.containerName || this.uploadDir,
      region: process.env.AWS_REGION || 'local',
      initialized: true
    };
  }
}

module.exports = new StorageService();