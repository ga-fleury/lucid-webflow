const ACCESS_CODE_MAP = {
    meta: '3422F14636A58D87DE63A20B8ADC0CBA',
    facebook: '3422F14636A58D87DE63A20B8ADC0CBA',
    fb: '3422F14636A58D87DE63A20B8ADC0CBA',
    instagram: '3422F14636A58D87DE63A20B8ADC0CBA',
    ig: '3422F14636A58D87DE63A20B8ADC0CBA',
    messenger: '3422F14636A58D87DE63A20B8ADC0CBA',

    google: '5EAA44246FFA4664BF95A8ED7D564724',
    googlesearch: '5EAA44246FFA4664BF95A8ED7D564724',
    search: '5EAA44246FFA4664BF95A8ED7D564724',

    youtube: 'DEB3B42F43CB0E6F55E3E50A60A103C1',
    yt: 'DEB3B42F43CB0E6F55E3E50A60A103C1',

    reddit: 'BB29F89C7FC06D4D99A900A7BBE228D0',

    tiktok: '0BA355ED4AAAA85CF53BCFA75123024D',
    tt: '0BA355ED4AAAA85CF53BCFA75123024D',

    pinterest: '6CA728C89DA82325848846617A79D064',
    pinterestads: '6CA728C89DA82325848846617A79D064',
    pinterest_paid: '6CA728C89DA82325848846617A79D064',

    twitter: 'B73C2D22763D1CE2143A3755C1D0AD3A',
    bing: '738AA8D3BC02EB8712ACD0EB2CF6DFD5',
    'trade desk': '5DG4AF1CD1244212EEA133AFD443D3',
    mntn: 'ED31512DC1GGC1F353B12BFA41A3CD',

    default: '928AA4E1CD199B9D73A1A3B7DBC7F4F7',
}

;(function ()
{
    function getParam(name)
    {
        const m = new URLSearchParams(window.location.search).get(name)
        return m ? m.trim() : null
    }

    function normalizeSource(src)
    {
        if (!src) return null
        const s = src.toLowerCase()

        // exact short aliases first
        if (s === 'yt') return 'youtube'
        if (s === 'tt') return 'tiktok'

        if (
            s.includes('facebook') ||
            s.includes('meta') ||
            s.includes('messenger') ||
            s.includes('instagram') ||
            s === 'ig' ||
            s === 'fb'
        )
            return 'meta'
        if (s.includes('google') || s === 'googlesearch' || s === 'search') return 'google'
        if (s.includes('youtube')) return 'youtube'
        if (s.includes('reddit')) return 'reddit'
        if (s.includes('tiktok')) return 'tiktok'
        if (s.includes('pinterest')) return 'pinterest'
        return s
    }

    const utm = getParam('utm_source')
    const source = normalizeSource(utm)
    const placement = getParam('placement')

    // Check if we have a source match, otherwise will use default
    let code = source && ACCESS_CODE_MAP[source]

    // If no source match (would use default), check sessionStorage first
    if (!code)
    {
        try
        {
            const existingCode = sessionStorage.getItem('ACCESS_CODE')
            if (existingCode)
            {
                // Use existing code from sessionStorage, don't overwrite with default
                code = existingCode
            }
            else
            {
                // No existing code, use default
                code = ACCESS_CODE_MAP.default
            }
        }
        catch (e)
        {
            // If sessionStorage access fails, fall back to default
            code = ACCESS_CODE_MAP.default
        }
    }

    window.ACCESS_CODE = code
    try
    {
        sessionStorage.setItem('ACCESS_CODE', code)
    }
    catch (e)
    {}

    window.getAccessCode = function ()
    {
        return window.ACCESS_CODE || sessionStorage.getItem('ACCESS_CODE') || ACCESS_CODE_MAP.default
    }

    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({
        event: 'access_code_set',
        access_source: source || 'unknown',
        access_code: code,
        placement: placement || null,
    })
})()
