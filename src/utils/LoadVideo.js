import Hls from 'hls.js'

export const LoadCloudVideo = (video, url) =>
{
    // Check if it's a plain video file (mp4, webm, mov, etc.) vs HLS stream
    const isPlainVideo = /\.(mp4|webm|mov|avi|ogv)(\?.*)?$/i.test(url)

    // For plain video files, just set the src directly
    if (isPlainVideo)
    {
        return new Promise((resolve, reject) =>
        {
            // Set preload to auto to load the video as soon as possible
            video.preload = 'auto'

            video.src = url

            video.addEventListener('error', (e) =>
            {
                console.error('[LoadCloudVideo] Error loading video:', e)
                reject(new Error(`Failed to load video: ${video.error?.message || 'Unknown error'}`))
            })

            video.addEventListener('loadedmetadata', () =>
            {
                const autoplay = video.getAttribute('autoplay')

                if (autoplay == 'true')
                {
                    video.play().catch((err) =>
                    {
                        console.error('[LoadCloudVideo] Failed to play video:', err)
                    })
                }
                resolve()
            })

            // Explicitly trigger load to start downloading immediately
            video.load()
        })
    }

    // For HLS streams (.m3u8), use HLS.js
    if (Hls.isSupported())
    {
        const hls = new Hls({
            capLevelToPlayerSize: false,
            ignoreDevicePixelRatio: true,
        })

        hls.loadSource(url)
        hls.attachMedia(video)

        return new Promise((resolve) =>
        {
            hls.on(Hls.Events.LEVEL_LOADED, () =>
            {
                if (video.getAttribute('autoplay') == 'true') video.play()

                resolve()
            })
        })
    }
    else if (video.canPlayType('application/vnd.apple.mpegurl'))
    {
        return new Promise((resolve) =>
        {
            video.src = url
            video.addEventListener('loadedmetadata', () =>
            {
                if (video.getAttribute('autoplay') == 'true') video.play()
                resolve()
            })
        })
    }
}
