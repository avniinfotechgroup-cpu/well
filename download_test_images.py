#!/usr/bin/env python3
"""
Download test images from internet for well analyzer testing
"""

import os
import sys
import requests
from urllib.parse import urlparse

# Test image URLs
TEST_IMAGES = {
    # Cup images
    "cup1.jpg": "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=800",  # Coffee cup top view
    "cup2.jpg": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800",  # Coffee cup
    "cup3.jpg": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800",  # Cup from above
    "cup4.jpg": "https://images.unsplash.com/photo-1511920170033-f8396924c348?w=800",  # Tea cup
    
    # Well images
    "well1.jpg": "https://images.unsplash.com/photo-1582268611958-ebfd161ef9cf?w=800",  # Stone well
    "well2.jpg": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=800",  # Water well
    "well3.jpg": "https://images.unsplash.com/photo-1590736969955-71cc94901144?w=800",  # Well opening
    "well4.jpg": "https://images.unsplash.com/photo-1563089145-599997674d42?w=800",  # Ancient well
}

def download_image(url, filename):
    """Download an image from URL"""
    try:
        print(f"📥 Downloading {filename}...")
        response = requests.get(url, timeout=10, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        
        if response.status_code == 200:
            with open(filename, 'wb') as f:
                f.write(response.content)
            print(f"✅ Downloaded {filename}")
            return True
        else:
            print(f"❌ Failed to download {filename}: HTTP {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error downloading {filename}: {e}")
        return False

def main():
    # Create test-images directory
    os.makedirs("test-images", exist_ok=True)
    os.chdir("test-images")
    
    print("🚀 Starting image downloads...\n")
    
    downloaded = []
    failed = []
    
    for filename, url in TEST_IMAGES.items():
        if download_image(url, filename):
            downloaded.append(filename)
        else:
            failed.append(filename)
    
    print(f"\n📊 Summary:")
    print(f"✅ Downloaded: {len(downloaded)}")
    print(f"❌ Failed: {len(failed)}")
    
    if downloaded:
        print(f"\n🎯 Images saved in: {os.getcwd()}")
        print(f"\n🧪 To test, run:")
        print(f"python ../well_analyzer.py {' '.join(downloaded)}")
    
    return 0 if not failed else 1

if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n\n⚠️  Download cancelled by user")
        sys.exit(1)
