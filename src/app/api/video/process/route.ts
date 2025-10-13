import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { 
      youtubeUrl, 
      aspectRatio, 
      quality, 
      segmentStart, 
      segmentEnd, 
      cropFrame,
      containerDimensions
    } = body

    // Validate input
    if (!youtubeUrl) {
      return NextResponse.json(
        { error: 'YouTube URL is required' },
        { status: 400 }
      )
    }

    // Initialize ZAI SDK
    const zai = await ZAI.create()

    // Use ZAI to process the video
    const processingPrompt = `
    I need to process a YouTube video for converting to vertical Shorts format. Here are the details:
    
    - YouTube URL: ${youtubeUrl}
    - Aspect Ratio: ${aspectRatio}
    - Quality: ${quality}
    - Segment: ${segmentStart}s to ${segmentEnd}s
    - Crop Frame: X=${cropFrame.x}px, Y=${cropFrame.y}px, Width=${cropFrame.width}px, Height=${cropFrame.height}px
    - Container: ${containerDimensions?.width || 'N/A'}x${containerDimensions?.height || 'N/A'}px
    - Actual Ratio: ${(cropFrame.width / cropFrame.height).toFixed(3)}
    
    Please provide guidance on how to process this video, including:
    1. Video extraction methods
    2. Cropping and resizing techniques with the specified frame dimensions
    3. Quality optimization
    4. Format conversion recommendations
    
    This is for a web application that helps users convert YouTube videos to vertical format.
    The crop frame defines exactly which portion of the video to extract in pixel coordinates.
    `

    const response = await zai.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: 'You are a video processing expert helping with YouTube to Shorts conversion.'
        },
        {
          role: 'user',
          content: processingPrompt
        }
      ],
      temperature: 0.7,
      max_tokens: 1000
    })

    const advice = response.choices[0]?.message?.content

    // Simulate processing steps
    const processingSteps = [
      { step: 'Video bilgileri alınıyor...', progress: 20 },
      { step: 'Video indiriliyor...', progress: 40 },
      { step: `Kadraj uygulanıyor (${cropFrame.width.toFixed(0)}x${cropFrame.height.toFixed(0)}px)`, progress: 60 },
      { step: 'Format dönüştürülüyor...', progress: 80 },
      { step: 'İşlem tamamlandı!', progress: 100 }
    ]

    // Return processing information
    return NextResponse.json({
      success: true,
      message: 'Video processing started',
      processingSteps,
      advice,
      estimatedTime: '2-3 dakika',
      outputFormat: 'MP4',
      outputResolution: getResolutionForAspectRatio(aspectRatio, quality),
      cropInfo: {
        aspectRatio,
        frame: cropFrame,
        container: containerDimensions,
        actualRatio: cropFrame.width / cropFrame.height
      }
    })

  } catch (error) {
    console.error('Video processing error:', error)
    return NextResponse.json(
      { error: 'Video processing failed' },
      { status: 500 }
    )
  }
}

function getResolutionForAspectRatio(aspectRatio: string, quality: string) {
  const aspectRatios: Record<string, { width: number; height: number }> = {
    '9:16': { width: 9, height: 16 },
    '4:5': { width: 4, height: 5 },
    '1:1': { width: 1, height: 1 },
    '16:9': { width: 16, height: 9 }
  }

  const baseResolutions: Record<string, number> = {
    '1080p': 1080,
    '720p': 720,
    '480p': 480
  }

  const ratio = aspectRatios[aspectRatio] || { width: 9, height: 16 }
  const baseDimension = baseResolutions[quality] || 720

  let width: number, height: number

  if (ratio.width >= ratio.height) { // Landscape or Square
    width = baseDimension
    height = Math.round((baseDimension * ratio.height) / ratio.width)
  } else { // Portrait
    height = baseDimension
    width = Math.round((baseDimension * ratio.width) / ratio.height)
  }

  return { width, height }
}