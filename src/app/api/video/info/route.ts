import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { youtubeUrl } = body

    // Validate input
    if (!youtubeUrl) {
      return NextResponse.json(
        { error: 'YouTube URL is required' },
        { status: 400 }
      )
    }

    // Initialize ZAI SDK
    const zai = await ZAI.create()

    // Use ZAI to get video information
    const infoPrompt = `
    I need to extract information from this YouTube URL: ${youtubeUrl}
    
    Please help me get the following video details:
    1. Video title
    2. Video duration in seconds
    3. Video thumbnail URL
    4. Video description
    5. Channel name
    
    This is for a video processing application that converts YouTube videos to Shorts format.
    Please provide realistic example data if you cannot access the actual video information.
    `

    const response = await zai.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: 'You are a YouTube video information extractor. Provide realistic video data for demonstration purposes.'
        },
        {
          role: 'user',
          content: infoPrompt
        }
      ],
      temperature: 0.3,
      max_tokens: 500
    })

    const aiResponse = response.choices[0]?.message?.content

    // For demo purposes, return mock data
    const mockVideoData = {
      id: 'demo-' + Date.now(),
      title: 'Örnek YouTube Videosu',
      duration: 180, // 3 minutes
      thumbnail: 'https://via.placeholder.com/320x180/6366f1/ffffff?text=Video+Thumbnail',
      url: youtubeUrl,
      channel: 'Örnek Kanal',
      description: 'Bu bir örnek video açıklamasıdır.'
    }

    return NextResponse.json({
      success: true,
      video: mockVideoData,
      aiAdvice: aiResponse
    })

  } catch (error) {
    console.error('Video info extraction error:', error)
    return NextResponse.json(
      { error: 'Failed to extract video information' },
      { status: 500 }
    )
  }
}