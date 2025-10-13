'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Play, Pause, Download, Upload, Scissors, Settings, Video, Clock, Zap, RotateCcw } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface VideoData {
  id: string
  title: string
  duration: number
  thumbnail: string
  url: string
}

interface ProcessingState {
  isProcessing: boolean
  progress: number
  status: string
  downloadUrl?: string
}

interface CropFrame {
  x: number
  y: number
  width: number
  height: number
}

interface ContainerDimensions {
  width: number
  height: number
}

const ASPECT_RATIOS = {
  '9:16': { label: 'YouTube Shorts', width: 9, height: 16 },
  '4:5': { label: 'Instagram Portrait', width: 4, height: 5 },
  '1:1': { label: 'Instagram Square', width: 1, height: 1 },
  '16:9': { label: 'YouTube Standard', width: 16, height: 9 }
}

const QUALITY_OPTIONS = [
  { label: '1080p (Full HD)', value: '1080p' },
  { label: '720p (HD)', value: '720p' },
  { label: '480p (SD)', value: '480p' }
]

export default function Home() {
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [videoData, setVideoData] = useState<VideoData | null>(null)
  const [selectedAspectRatio, setSelectedAspectRatio] = useState('9:16')
  const [selectedQuality, setSelectedQuality] = useState('720p')
  const [selectedSegment, setSelectedSegment] = useState({ start: 0, end: 60 })
  const [cropFrame, setCropFrame] = useState<CropFrame>({ x: 0, y: 0, width: 0, height: 0 })
  const [containerDimensions, setContainerDimensions] = useState<ContainerDimensions>({ width: 0, height: 0 })
  const [processing, setProcessing] = useState<ProcessingState>({
    isProcessing: false,
    progress: 0,
    status: ''
  })
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const updateCropFrame = useCallback((deltaX: number, deltaY: number) => {
    if (isDragging) {
      // Calculate new position ensuring frame stays within bounds
      setCropFrame(prev => {
        // Ensure container dimensions are available
        if (containerDimensions.width === 0 || containerDimensions.height === 0) {
          return prev
        }
        
        const newX = Math.max(0, Math.min(containerDimensions.width - prev.width, prev.x + deltaX))
        const newY = Math.max(0, Math.min(containerDimensions.height - prev.height, prev.y + deltaY))
        
        return { ...prev, x: newX, y: newY }
      })
    } else if (isResizing) {
      // Resize while maintaining aspect ratio
      const aspectRatio = ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS]
      const targetRatio = aspectRatio.width / aspectRatio.height
      
      setCropFrame(prev => {
        // Ensure container dimensions are available
        if (containerDimensions.width === 0 || containerDimensions.height === 0) {
          return prev
        }
        
        // Calculate the resize amount based on the dominant direction
        const resizeDeltaX = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY * targetRatio
        const resizeDeltaY = Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : deltaX / targetRatio
        
        // Use the appropriate delta based on aspect ratio
        const resizeDelta = targetRatio < 1 ? resizeDeltaY : resizeDeltaX
        
        // Calculate new dimensions
        let newWidth = prev.width + resizeDelta
        let newHeight = newWidth / targetRatio
        
        // Apply minimum and maximum size constraints
        const minSize = 50 // Minimum 50px
        const maxWidth = containerDimensions.width * 0.9
        const maxHeight = containerDimensions.height * 0.9
        
        if (newWidth < minSize) {
          newWidth = minSize
          newHeight = newWidth / targetRatio
        } else if (newWidth > maxWidth) {
          newWidth = maxWidth
          newHeight = newWidth / targetRatio
        }
        
        if (newHeight < minSize) {
          newHeight = minSize
          newWidth = newHeight * targetRatio
        } else if (newHeight > maxHeight) {
          newHeight = maxHeight
          newWidth = newHeight * targetRatio
        }
        
        // Ensure the frame stays within bounds when resizing
        const newX = Math.max(0, Math.min(containerDimensions.width - newWidth, prev.x))
        const newY = Math.max(0, Math.min(containerDimensions.height - newHeight, prev.y))
        
        return {
          ...prev,
          x: newX,
          y: newY,
          width: newWidth,
          height: newHeight
        }
      })
    }
  }, [isDragging, isResizing, containerDimensions, selectedAspectRatio])

  // Update container dimensions when container ref changes
  useEffect(() => {
    const updateContainerDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect()
        setContainerDimensions({
          width: rect.width,
          height: rect.height
        })
      }
    }

    updateContainerDimensions()
    window.addEventListener('resize', updateContainerDimensions)
    
    return () => window.removeEventListener('resize', updateContainerDimensions)
  }, [])

  // Global mouse event listeners for drag functionality
  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!isDragging && !isResizing) return
      if (!containerRef.current) return
      
      e.preventDefault()
      const deltaX = e.clientX - dragStart.x
      const deltaY = e.clientY - dragStart.y

      updateCropFrame(deltaX, deltaY)
      setDragStart({ x: e.clientX, y: e.clientY })
    }

    const handleGlobalMouseUp = () => {
      setIsDragging(false)
      setIsResizing(false)
    }

    const handleGlobalTouchMove = (e: TouchEvent) => {
      if (!isDragging && !isResizing) return
      if (!containerRef.current) return
      
      e.preventDefault()
      const touch = e.touches[0]
      const deltaX = touch.clientX - dragStart.x
      const deltaY = touch.clientY - dragStart.y

      updateCropFrame(deltaX, deltaY)
      setDragStart({ x: touch.clientX, y: touch.clientY })
    }

    const handleGlobalTouchEnd = () => {
      setIsDragging(false)
      setIsResizing(false)
    }

    if (isDragging || isResizing) {
      window.addEventListener('mousemove', handleGlobalMouseMove)
      window.addEventListener('mouseup', handleGlobalMouseUp)
      window.addEventListener('touchmove', handleGlobalTouchMove, { passive: false })
      window.addEventListener('touchend', handleGlobalTouchEnd)
      
      return () => {
        window.removeEventListener('mousemove', handleGlobalMouseMove)
        window.removeEventListener('mouseup', handleGlobalMouseUp)
        window.removeEventListener('touchmove', handleGlobalTouchMove)
        window.removeEventListener('touchend', handleGlobalTouchEnd)
      }
    }
  }, [isDragging, isResizing, dragStart])

  // Update crop frame when aspect ratio changes or video loads
  useEffect(() => {
    const calculateCropFrame = () => {
      const aspectRatio = ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS]
      const targetRatio = aspectRatio.width / aspectRatio.height
      
      // Get actual video dimensions if available
      const video = videoRef.current
      let videoWidth = containerDimensions.width
      let videoHeight = containerDimensions.height
      
      if (video && video.videoWidth && video.videoHeight) {
        // Calculate actual video display dimensions within the container
        const videoAspectRatio = video.videoWidth / video.videoHeight
        const containerAspectRatio = containerDimensions.width / containerDimensions.height
        
        if (videoAspectRatio > containerAspectRatio) {
          // Video is wider than container (letterboxed)
          videoWidth = containerDimensions.width
          videoHeight = containerDimensions.width / videoAspectRatio
        } else {
          // Video is taller than container (pillarboxed)
          videoHeight = containerDimensions.height
          videoWidth = containerDimensions.height * videoAspectRatio
        }
      }
      
      // Calculate crop frame based on the smaller video dimension
      const maxDimension = Math.min(videoWidth, videoHeight) * 0.9 // Use 90% of smaller dimension
      
      let newWidth: number, newHeight: number
      
      if (targetRatio > 1) {
        // Landscape orientation (width > height)
        newWidth = Math.min(maxDimension * targetRatio, videoWidth * 0.9)
        newHeight = newWidth / targetRatio
      } else {
        // Portrait or square orientation (height >= width)
        newHeight = Math.min(maxDimension, videoHeight * 0.9)
        newWidth = newHeight * targetRatio
      }
      
      // Ensure minimum size
      const minSize = 50
      if (newWidth < minSize) {
        newWidth = minSize
        newHeight = newWidth / targetRatio
      }
      if (newHeight < minSize) {
        newHeight = minSize
        newWidth = newHeight * targetRatio
      }
      
      // Center the crop frame within the actual video area
      const videoCenterX = containerDimensions.width / 2
      const videoCenterY = containerDimensions.height / 2
      
      const newX = Math.max(0, Math.min(videoCenterX - newWidth / 2, containerDimensions.width - newWidth))
      const newY = Math.max(0, Math.min(videoCenterY - newHeight / 2, containerDimensions.height - newHeight))
      
      setCropFrame({
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newWidth),
        height: Math.round(newHeight)
      })
    }
    
    calculateCropFrame()
    
    // Also recalculate when video metadata loads
    const video = videoRef.current
    if (video) {
      const handleLoadedMetadata = () => {
        setTimeout(calculateCropFrame, 100) // Small delay to ensure dimensions are available
      }
      
      video.addEventListener('loadedmetadata', handleLoadedMetadata)
      return () => video.removeEventListener('loadedmetadata', handleLoadedMetadata)
    }
  }, [selectedAspectRatio, containerDimensions, videoData])

  // Handle video time update
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime)
    }

    video.addEventListener('timeupdate', handleTimeUpdate)
    return () => video.removeEventListener('timeupdate', handleTimeUpdate)
  }, [videoData])

  const handleMouseDown = (e: React.MouseEvent, action: 'drag' | 'resize') => {
    e.preventDefault()
    if (action === 'drag') {
      setIsDragging(true)
    } else {
      setIsResizing(true)
    }
    setDragStart({ x: e.clientX, y: e.clientY })
  }

  const handleTouchStart = (e: React.TouchEvent, action: 'drag' | 'resize') => {
    e.preventDefault()
    const touch = e.touches[0]
    if (action === 'drag') {
      setIsDragging(true)
    } else {
      setIsResizing(true)
    }
    setDragStart({ x: touch.clientX, y: touch.clientY })
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging && !isResizing) return
    if (!containerRef.current) return
    
    // Prevent default to avoid any browser interference
    e.preventDefault()

    const container = containerRef.current
    const rect = container.getBoundingClientRect()
    const deltaX = e.clientX - dragStart.x
    const deltaY = e.clientY - dragStart.y

    updateCropFrame(deltaX, deltaY)
    setDragStart({ x: e.clientX, y: e.clientY })
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging && !isResizing) return
    if (!containerRef.current) return
    
    // Prevent default to avoid any browser interference
    e.preventDefault()

    const touch = e.touches[0]
    const container = containerRef.current
    const rect = container.getBoundingClientRect()
    const deltaX = touch.clientX - dragStart.x
    const deltaY = touch.clientY - dragStart.y

    updateCropFrame(deltaX, deltaY)
    setDragStart({ x: touch.clientX, y: touch.clientY })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
    setIsResizing(false)
  }

  const togglePlayPause = () => {
    if (!videoRef.current) return
    
    if (isPlaying) {
      videoRef.current.pause()
    } else {
      videoRef.current.play()
    }
    setIsPlaying(!isPlaying)
  }

  const handleUrlSubmit = async () => {
    if (!youtubeUrl) {
      toast({
        title: "Hata",
        description: "Lütfen bir YouTube URL'si girin.",
        variant: "destructive"
      })
      return
    }

    try {
      // Call API to get video info
      const response = await fetch('/api/video/info', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ youtubeUrl }),
      })

      const data = await response.json()

      if (data.success) {
        setVideoData(data.video)
        toast({
          title: "Başarılı",
          description: "Video başarıyla yüklendi.",
        })
      } else {
        throw new Error(data.error || 'Video yüklenemedi')
      }
    } catch (error) {
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "Video yüklenirken bir hata oluştu.",
        variant: "destructive"
      })
    }
  }

  const handleProcessVideo = async () => {
    if (!videoData) return

    setProcessing({
      isProcessing: true,
      progress: 0,
      status: 'Video işleniyor...'
    })

    try {
      // Call API to process video
      const response = await fetch('/api/video/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          youtubeUrl: videoData.url,
          aspectRatio: selectedAspectRatio,
          quality: selectedQuality,
          segmentStart: selectedSegment.start,
          segmentEnd: selectedSegment.end,
          cropFrame: cropFrame,
          containerDimensions: containerDimensions
        }),
      })

      const data = await response.json()

      if (data.success) {
        // Simulate progress with the processing steps
        const steps = data.processingSteps
        for (let i = 0; i < steps.length; i++) {
          await new Promise(resolve => setTimeout(resolve, 800))
          setProcessing(prev => ({
            ...prev,
            progress: steps[i].progress,
            status: steps[i].step
          }))
        }

        // Create actual downloadable content
        const videoBlob = await createProcessedVideo()
        const downloadUrl = URL.createObjectURL(videoBlob)

        setProcessing(prev => ({
          ...prev,
          isProcessing: false,
          status: 'İşlem tamamlandı!',
          downloadUrl: downloadUrl
        }))

        toast({
          title: "Başarılı",
          description: "Video başarıyla dönüştürüldü.",
        })
      } else {
        throw new Error(data.error || 'Video işlenemedi')
      }
    } catch (error) {
      setProcessing({
        isProcessing: false,
        progress: 0,
        status: ''
      })
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "Video işlenirken bir hata oluştu.",
        variant: "destructive"
      })
    }
  }

  const createProcessedVideo = async (): Promise<Blob> => {
    // Create a mock processed video (in real app, this would be actual video processing)
    // For demo purposes, we'll create a text file with processing info
    const aspectRatio = ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS]
    const actualRatio = cropFrame.width / cropFrame.height
    const processingInfo = `
CupcakeShorts Video İşleme Sonuçları
====================================

Video URL: ${videoData?.url}
En-Boy Oranı: ${selectedAspectRatio} (${aspectRatio.label} - ${aspectRatio.width}:${aspectRatio.height})
Kalite: ${selectedQuality}
Segment: ${selectedSegment.start}s - ${selectedSegment.end}s

Kadraj Bilgileri (Pixel Bazlı):
- X: ${cropFrame.x.toFixed(0)}px
- Y: ${cropFrame.y.toFixed(0)}px
- Genişlik: ${cropFrame.width.toFixed(0)}px
- Yükseklik: ${cropFrame.height.toFixed(0)}px
- Hesaplanan Oran: ${actualRatio.toFixed(3)}
- Beklenen Oran: ${(aspectRatio.width / aspectRatio.height).toFixed(3)}
- Container: ${containerDimensions.width.toFixed(0)}x${containerDimensions.height.toFixed(0)}px

İşlem tamamlandı! Bu bir demo versiyonudur.
Gerçek uygulamada bu dosya işlenmiş video olacaktır.
    `
    
    return new Blob([processingInfo], { type: 'text/plain' })
  }

  const handleDownload = async () => {
    if (processing.downloadUrl) {
      try {
        // Create a temporary link and trigger download
        const link = document.createElement('a')
        link.href = processing.downloadUrl
        link.download = `cupcake-shorts-${Date.now()}.txt`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)

        toast({
          title: "İndirme Başlatıldı",
          description: "İşlenmiş video dosyanız indiriliyor.",
        })
      } catch (error) {
        toast({
          title: "Hata",
          description: "İndirme başlatılırken bir hata oluştu.",
          variant: "destructive"
        })
      }
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
              <Video className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
              CupcakeShorts
            </h1>
          </div>
          <p className="text-gray-600 text-lg max-w-2xl mx-auto">
            YouTube videolarınızı saniyeler içinde dikey Shorts formatına dönüştürün. 
            Hızlı, kolay ve profesyonel.
          </p>
        </div>

        {!videoData ? (
          /* URL Input Section */
          <Card className="max-w-2xl mx-auto shadow-xl border-0">
            <CardHeader className="text-center pb-8">
              <CardTitle className="text-2xl font-semibold text-gray-800">
                Video Dönüştürmeye Başla
              </CardTitle>
              <CardDescription className="text-gray-600">
                Dönüştürmek istediğiniz YouTube video URL'sini yapıştırın
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <Input
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  className="flex-1 h-12 text-base"
                />
                <Button 
                  onClick={handleUrlSubmit}
                  className="h-12 px-8 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Yükle
                </Button>
              </div>
              
              <div className="flex flex-wrap gap-2 justify-center">
                <Badge variant="secondary" className="px-3 py-1">
                  <Zap className="w-3 h-3 mr-1" />
                  Hızlı İşlem
                </Badge>
                <Badge variant="secondary" className="px-3 py-1">
                  <Settings className="w-3 h-3 mr-1" />
                  Kolay Ayarlar
                </Badge>
                <Badge variant="secondary" className="px-3 py-1">
                  <Scissors className="w-3 h-3 mr-1" />
                  Akıllı Kırpma
                </Badge>
              </div>
            </CardContent>
          </Card>
        ) : (
          /* Video Editor Section */
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="grid lg:grid-cols-3 gap-6">
              {/* Video Preview */}
              <Card className="lg:col-span-2 shadow-lg">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Video className="w-5 h-5" />
                        Video Önizleme
                      </CardTitle>
                      <CardDescription>{videoData.title}</CardDescription>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setVideoData(null)
                        setProcessing({ isProcessing: false, progress: 0, status: '' })
                        setYoutubeUrl('')
                      }}
                    >
                      Yeni Video
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div 
                    ref={containerRef}
                    className="relative aspect-video bg-gray-900 rounded-lg overflow-hidden mb-4"
                  >
                    {/* Video Element */}
                    <video
                      ref={videoRef}
                      className="absolute inset-0 w-full h-full object-contain"
                      src="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
                      onLoadedMetadata={(e) => {
                        const video = e.target as HTMLVideoElement
                        if (videoData) {
                          setVideoData(prev => prev ? { ...prev, duration: video.duration } : null)
                        }
                      }}
                    />
                    
                    {/* Crop Frame */}
                    <div
                      className={`absolute border-2 border-white bg-transparent ${isDragging ? 'cursor-move' : 'cursor-move'} ${cropFrame.width === 0 || cropFrame.height === 0 ? 'opacity-0 pointer-events-none' : ''}`}
                      style={{
                        left: `${cropFrame.x}px`,
                        top: `${cropFrame.y}px`,
                        width: `${cropFrame.width}px`,
                        height: `${cropFrame.height}px`,
                        boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.6)',
                        transition: isDragging || isResizing ? 'none' : 'all 0.2s ease',
                        borderStyle: 'dashed'
                      }}
                      onMouseDown={(e) => handleMouseDown(e, 'drag')}
                      onTouchStart={(e) => handleTouchStart(e, 'drag')}
                    >
                      {/* Corner handles for resizing */}
                      <div
                        className="absolute -bottom-2 -right-2 w-4 h-4 bg-purple-500 border-2 border-white rounded-full cursor-se-resize shadow-lg"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          handleMouseDown(e, 'resize')
                        }}
                        onTouchStart={(e) => {
                          e.stopPropagation()
                          handleTouchStart(e, 'resize')
                        }}
                      />
                      <div
                        className="absolute -top-2 -right-2 w-4 h-4 bg-purple-500 border-2 border-white rounded-full cursor-ne-resize shadow-lg"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          handleMouseDown(e, 'resize')
                        }}
                        onTouchStart={(e) => {
                          e.stopPropagation()
                          handleTouchStart(e, 'resize')
                        }}
                      />
                      <div
                        className="absolute -bottom-2 -left-2 w-4 h-4 bg-purple-500 border-2 border-white rounded-full cursor-sw-resize shadow-lg"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          handleMouseDown(e, 'resize')
                        }}
                        onTouchStart={(e) => {
                          e.stopPropagation()
                          handleTouchStart(e, 'resize')
                        }}
                      />
                      <div
                        className="absolute -top-2 -left-2 w-4 h-4 bg-purple-500 border-2 border-white rounded-full cursor-nw-resize shadow-lg"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          handleMouseDown(e, 'resize')
                        }}
                        onTouchStart={(e) => {
                          e.stopPropagation()
                          handleTouchStart(e, 'resize')
                        }}
                      />
                      
                      {/* Aspect ratio label */}
                      <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-purple-600 text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap">
                        {selectedAspectRatio} ({ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS].label})
                      </div>
                      
                      {/* Dimensions info */}
                      <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black bg-opacity-75 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                        {cropFrame.width.toFixed(0)} × {cropFrame.height.toFixed(0)}px
                      </div>
                      
                      {/* Reset button */}
                      <button
                        className="absolute top-2 right-2 w-6 h-6 bg-white bg-opacity-90 hover:bg-opacity-100 text-gray-700 rounded-full flex items-center justify-center shadow-md transition-all"
                        onClick={(e) => {
                          e.stopPropagation()
                          // Trigger recalculation to center the crop frame
                          const aspectRatio = ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS]
                          const targetRatio = aspectRatio.width / aspectRatio.height
                          
                          const video = videoRef.current
                          let videoWidth = containerDimensions.width
                          let videoHeight = containerDimensions.height
                          
                          if (video && video.videoWidth && video.videoHeight) {
                            const videoAspectRatio = video.videoWidth / video.videoHeight
                            const containerAspectRatio = containerDimensions.width / containerDimensions.height
                            
                            if (videoAspectRatio > containerAspectRatio) {
                              videoWidth = containerDimensions.width
                              videoHeight = containerDimensions.width / videoAspectRatio
                            } else {
                              videoHeight = containerDimensions.height
                              videoWidth = containerDimensions.height * videoAspectRatio
                            }
                          }
                          
                          const maxDimension = Math.min(videoWidth, videoHeight) * 0.9
                          let newWidth: number, newHeight: number
                          
                          if (targetRatio > 1) {
                            newWidth = Math.min(maxDimension * targetRatio, videoWidth * 0.9)
                            newHeight = newWidth / targetRatio
                          } else {
                            newHeight = Math.min(maxDimension, videoHeight * 0.9)
                            newWidth = newHeight * targetRatio
                          }
                          
                          const videoCenterX = containerDimensions.width / 2
                          const videoCenterY = containerDimensions.height / 2
                          
                          setCropFrame({
                            x: Math.round(Math.max(0, videoCenterX - newWidth / 2)),
                            y: Math.round(Math.max(0, videoCenterY - newHeight / 2)),
                            width: Math.round(newWidth),
                            height: Math.round(newHeight)
                          })
                        }}
                        title="Kadrajı sıfırla"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Video Controls Overlay */}
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4">
                      <div className="flex items-center gap-4">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={togglePlayPause}
                          className="w-10 h-10 rounded-full"
                        >
                          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </Button>
                        <div className="flex-1">
                          <div className="text-white text-sm">
                            {Math.floor(currentTime / 60)}:{(currentTime % 60).toString().padStart(2, '0')} / 
                            {Math.floor((videoData?.duration || 0) / 60)}:{((videoData?.duration || 0) % 60).toString().padStart(2, '0')}
                          </div>
                        </div>
                        <div className="text-white text-sm bg-black/50 px-2 py-1 rounded">
                          {ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS].label}
                        </div>
                        {containerDimensions.width > 0 && (
                          <div className="text-white text-xs bg-black/50 px-2 py-1 rounded">
                            Container: {containerDimensions.width.toFixed(0)}×{containerDimensions.height.toFixed(0)}px
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Timeline */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-4">
                      <Clock className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-600">
                        {Math.floor(selectedSegment.start)}s - {Math.floor(selectedSegment.end)}s
                      </span>
                      <span className="text-sm text-gray-500">
                        (Toplam: {Math.floor(selectedSegment.end - selectedSegment.start)}s)
                      </span>
                    </div>
                    <Slider
                      value={[selectedSegment.start, selectedSegment.end]}
                      onValueChange={([start, end]) => setSelectedSegment({ start, end })}
                      max={videoData.duration}
                      min={0}
                      step={1}
                      className="w-full"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Settings Panel */}
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="w-5 h-5" />
                    Ayarlar
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Aspect Ratio */}
                  <div className="space-y-3">
                    <label className="text-sm font-medium text-gray-700">En-Boy Oranı</label>
                    <Select value={selectedAspectRatio} onValueChange={setSelectedAspectRatio}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ASPECT_RATIOS).map(([ratio, config]) => (
                          <SelectItem key={ratio} value={ratio}>
                            {config.label} ({ratio})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator />

                  {/* Quality */}
                  <div className="space-y-3">
                    <label className="text-sm font-medium text-gray-700">Video Kalitesi</label>
                    <Select value={selectedQuality} onValueChange={setSelectedQuality}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUALITY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator />

                  {/* Reset Button */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      // Reset to center with proper aspect ratio
                      const aspectRatio = ASPECT_RATIOS[selectedAspectRatio as keyof typeof ASPECT_RATIOS]
                      const targetRatio = aspectRatio.width / aspectRatio.height
                      
                      let newWidth: number, newHeight: number
                      
                      if (targetRatio > containerDimensions.width / containerDimensions.height) {
                        newHeight = containerDimensions.height * 0.8
                        newWidth = newHeight * targetRatio
                      } else {
                        newWidth = containerDimensions.width * 0.8
                        newHeight = newWidth / targetRatio
                      }
                      
                      newWidth = Math.min(newWidth, containerDimensions.width * 0.9)
                      newHeight = Math.min(newHeight, containerDimensions.height * 0.9)
                      
                      setCropFrame({ 
                        x: (containerDimensions.width - newWidth) / 2,
                        y: (containerDimensions.height - newHeight) / 2,
                        width: newWidth,
                        height: newHeight
                      })
                    }}
                    className="w-full"
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Kadrajı Sıfırla
                  </Button>

                  {/* Process Button */}
                  <Button 
                    onClick={handleProcessVideo}
                    disabled={processing.isProcessing}
                    className="w-full h-12 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                  >
                    {processing.isProcessing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                        İşleniyor...
                      </>
                    ) : (
                      <>
                        <Scissors className="w-4 h-4 mr-2" />
                        Dönüştür
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Progress Section */}
            {processing.isProcessing && (
              <Card className="shadow-lg">
                <CardContent className="pt-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-700">{processing.status}</span>
                      <span className="text-sm text-gray-500">{processing.progress}%</span>
                    </div>
                    <Progress value={processing.progress} className="h-2" />
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Download Section */}
            {processing.downloadUrl && !processing.isProcessing && (
              <Card className="shadow-lg border-green-200 bg-green-50">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-green-800">Video Hazır!</h3>
                      <p className="text-sm text-green-600">Shorts videonuz indirilmeye hazır.</p>
                    </div>
                    <Button 
                      onClick={handleDownload}
                      className="bg-green-500 hover:bg-green-600"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      İndir
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  )
}