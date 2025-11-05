import { NextRequest, NextResponse } from 'next/server'
import ytdl from 'ytdl-core'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { youtubeUrl } = body

    if (!youtubeUrl || !ytdl.validateURL(youtubeUrl)) {
      return NextResponse.json(
        { error: 'A valid YouTube URL is required' },
        { status: 400 }
      )
    }

    const videoInfo = await ytdl.getInfo(youtubeUrl)
    const videoDetails = videoInfo.videoDetails

    const videoData = {
      id: videoDetails.videoId,
      title: videoDetails.title,
      duration: parseInt(videoDetails.lengthSeconds, 10),
      thumbnail: videoDetails.thumbnails[videoDetails.thumbnails.length - 1].url, // Get highest quality thumbnail
      url: videoDetails.video_url,
      channel: videoDetails.ownerChannelName,
      description: videoDetails.description || '',
    }

    return NextResponse.json({
      success: true,
      video: videoData,
    })
  } catch (error) {
    console.error('Video info extraction error:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json(
      { error: `Failed to extract video information: ${errorMessage}` },
      { status: 500 }
    )
  }
}
