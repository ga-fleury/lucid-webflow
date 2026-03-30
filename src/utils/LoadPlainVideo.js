export const LoadPlainVideo = (video, url) =>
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
