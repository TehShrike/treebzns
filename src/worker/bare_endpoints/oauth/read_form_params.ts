export default async (request: Request): Promise<URLSearchParams | null> => {
	const content_type = request.headers.get('Content-Type') ?? ''
	if (!/^application\/x-www-form-urlencoded\s*(;|$)/i.test(content_type)) return null
	return new URLSearchParams(await request.text())
}
