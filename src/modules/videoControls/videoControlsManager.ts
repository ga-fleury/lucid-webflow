export interface VideoControlsManagedInstance {
    pauseFromManager(): void
    isActive(): boolean
    playFromManager(): void
}

class VideoControlsManager
{
    private instances: Set<VideoControlsManagedInstance> = new Set()

    register(instance: VideoControlsManagedInstance): () => void
    {
        this.instances.add(instance)
        return () => this.unregister(instance)
    }

    unregister(instance: VideoControlsManagedInstance): void
    {
        this.instances.delete(instance)
    }

    requestActivation(instance: VideoControlsManagedInstance): void
    {
        this.instances.forEach((candidate) =>
        {
            if (candidate !== instance && candidate.isActive())
            {
                candidate.pauseFromManager()
            }
        })
    }

    playNext(current: VideoControlsManagedInstance): void
    {
        const orderedInstances = Array.from(this.instances)
        const currentIndex = orderedInstances.indexOf(current)

        if (currentIndex === -1)
        {
            return
        }

        for (let index = currentIndex + 1; index < orderedInstances.length; index += 1)
        {
            const candidate = orderedInstances[index]

            if (candidate && candidate !== current)
            {
                candidate.playFromManager()
                return
            }
        }
    }
}

export const videoControlsManager = new VideoControlsManager()
