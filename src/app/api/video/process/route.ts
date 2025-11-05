import { NextRequest, NextResponse } from 'next/server';
import ytdl from 'ytdl-core';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import fs from 'fs';
import path from 'path';
import os from 'os';

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

// Ensure the output directory exists
const outputDir = path.join(process.cwd(), 'public', 'videos');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      youtubeUrl,
      aspectRatio,
      quality,
      segmentStart,
      segmentEnd,
      cropFrame,
      containerDimensions,
    } = body;

    if (!youtubeUrl || !ytdl.validateURL(youtubeUrl)) {
      return NextResponse.json({ error: 'A valid YouTube URL is required' }, { status: 400 });
    }

    const videoInfo = await ytdl.getInfo(youtubeUrl);
    const format = ytdl.chooseFormat(videoInfo.formats, { quality: 'highestvideo', filter: 'videoandaudio' });

    const videoStream = ytdl(youtubeUrl, { format });
    const tempFilePath = path.join(os.tmpdir(), `${Date.now()}_${videoInfo.videoDetails.videoId}.mp4`);
    const outputFileName = `processed_${Date.now()}.mp4`;
    const outputFilePath = path.join(outputDir, outputFileName);

    const videoWidth = videoInfo.videoDetails.width;
    const videoHeight = videoInfo.videoDetails.height;

    const scaleFactorX = videoWidth / containerDimensions.width;
    const scaleFactorY = videoHeight / containerDimensions.height;

    const cropX = Math.round(cropFrame.x * scaleFactorX);
    const cropY = Math.round(cropFrame.y * scaleFactorY);
    const cropWidth = Math.round(cropFrame.width * scaleFactorX);
    const cropHeight = Math.round(cropFrame.height * scaleFactorY);

    const targetResolution = getResolutionForAspectRatio(aspectRatio, quality);

    await new Promise<void>((resolve, reject) => {
      videoStream.pipe(fs.createWriteStream(tempFilePath))
        .on('finish', () => {
          ffmpeg(tempFilePath)
            .setStartTime(segmentStart)
            .setDuration(segmentEnd - segmentStart)
            .videoFilter(`crop=${cropWidth}:${cropHeight}:${cropX}:${cropY},scale=${targetResolution.width}:${targetResolution.height}`)
            .outputOptions('-preset', 'ultrafast')
            .toFormat('mp4')
            .on('end', () => {
              fs.unlink(tempFilePath, (err) => {
                if (err) console.error('Error deleting temp file:', err);
                resolve();
              });
            })
            .on('error', (err) => {
              console.error('FFMPEG Error:', err);
              fs.unlink(tempFilePath, () => reject(err));
            })
            .save(outputFilePath);
        })
        .on('error', (err) => {
          console.error('Download Error:', err);
          reject(err);
        });
    });

    return NextResponse.json({
      success: true,
      message: 'Video processed successfully',
      downloadUrl: `/videos/${outputFileName}`,
    });
  } catch (error) {
    console.error('Video processing error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: `Video processing failed: ${errorMessage}` }, { status: 500 });
  }
}

function getResolutionForAspectRatio(aspectRatio: string, quality: string) {
    const aspectRatios: Record<string, { width: number; height: number }> = {
      '9:16': { width: 9, height: 16 },
      '4:5': { width: 4, height: 5 },
      '1:1': { width: 1, height: 1 },
      '16:9': { width: 16, height: 9 },
    };

    const baseResolutions: Record<string, number> = {
      '1080p': 1080,
      '720p': 720,
      '480p': 480,
    };

    const ratio = aspectRatios[aspectRatio] || { width: 9, height: 16 };
    const baseDimension = baseResolutions[quality] || 720;

    let width: number, height: number;

    if (ratio.width >= ratio.height) { // Landscape or Square
      width = baseDimension;
      height = Math.round((baseDimension * ratio.height) / ratio.width);
    } else { // Portrait
      height = baseDimension;
      width = Math.round((baseDimension * ratio.width) / ratio.height);
    }

    return { width, height };
  }
