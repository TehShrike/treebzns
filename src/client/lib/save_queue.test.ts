import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import make_save_queue from './save_queue.ts'

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

const make_started_saves = () => {
	const started_saves: PromiseWithResolvers<void>[] = []
	const run_save = () => {
		const started_save = Promise.withResolvers<void>()
		started_saves.push(started_save)
		return started_save.promise
	}
	const started_save = (index: number) => {
		const save = started_saves[index]
		assert.ok(save, `save ${index} started`)
		return save
	}
	return { started_saves, started_save, run_save }
}

test('save_queue: an explicit save runs when no save is in flight', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const saved = save_queue.save()
	await settle()
	assert.equal(started_saves.length, 1)

	started_save(0).resolve()
	await saved
})

test('save_queue: an explicit save waits for the save in flight, then runs', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	await settle()
	const second_saved = save_queue.save()
	await settle()
	assert.equal(started_saves.length, 1, `the second save waits while the first is in flight`)

	started_save(0).resolve()
	await first_saved
	await settle()
	assert.equal(started_saves.length, 2, `the second save starts after the first finishes`)

	started_save(1).resolve()
	await second_saved
})

test('save_queue: explicit saves share the one queued save', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	await settle()
	const second_saved = save_queue.save()
	const third_saved = save_queue.save()
	assert.equal(third_saved, second_saved, `the third save is the queued second save`)

	started_save(0).resolve()
	await first_saved
	await settle()
	started_save(1).resolve()
	await Promise.all([second_saved, third_saved])
	await settle()

	assert.equal(started_saves.length, 2, `one save in flight and one queued save ran`)
})

test('save_queue: explicit saves before the first save starts share that save', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	const second_saved = save_queue.save()
	assert.equal(second_saved, first_saved)
	await settle()

	started_save(0).resolve()
	await first_saved
	await settle()
	assert.equal(started_saves.length, 1)
})

test('save_queue: an explicit save queues again after the queued save starts', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	await settle()
	const second_saved = save_queue.save()
	started_save(0).resolve()
	await first_saved
	await settle()

	const third_saved = save_queue.save()
	assert.notEqual(third_saved, second_saved, `the second save is in flight, so the third save queues behind it`)

	started_save(1).resolve()
	await second_saved
	await settle()
	assert.equal(started_saves.length, 3)

	started_save(2).resolve()
	await third_saved
})

test('save_queue: an explicit save queues behind a save_if_not_already_saving save in flight', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	save_queue.save_if_not_already_saving()
	await settle()
	const saved = save_queue.save()
	await settle()
	assert.equal(started_saves.length, 1)

	started_save(0).resolve()
	await settle()
	assert.equal(started_saves.length, 2)

	started_save(1).resolve()
	await saved
})

test('save_queue: save_if_not_already_saving starts a save when no save is in flight', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	save_queue.save_if_not_already_saving()
	await settle()
	assert.equal(started_saves.length, 1)

	started_save(0).resolve()
	await settle()
	save_queue.save_if_not_already_saving()
	await settle()
	assert.equal(started_saves.length, 2, `save_if_not_already_saving starts a save again after the last save finishes`)
})

test('save_queue: save_if_not_already_saving starts no save while a save is in flight or queued', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	save_queue.save_if_not_already_saving()
	await settle()
	save_queue.save_if_not_already_saving()
	const second_saved = save_queue.save()
	save_queue.save_if_not_already_saving()

	started_save(0).resolve()
	await first_saved
	await settle()
	save_queue.save_if_not_already_saving()
	started_save(1).resolve()
	await second_saved
	await settle()

	assert.equal(started_saves.length, 2, `only the two explicit saves ran`)
})

test('save_queue: an explicit save runs after the save before it fails', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	const first_saved = save_queue.save()
	await settle()
	const second_saved = save_queue.save()

	started_save(0).reject(new Error(`first save failed`))
	await assert.rejects(first_saved, /first save failed/)
	await settle()
	assert.equal(started_saves.length, 2)

	started_save(1).resolve()
	await second_saved
})

test('save_queue: a failed save_if_not_already_saving save leaves the queue ready for the next save', async () => {
	const { started_saves, started_save, run_save } = make_started_saves()
	const save_queue = make_save_queue(run_save)

	save_queue.save_if_not_already_saving()
	await settle()
	started_save(0).reject(new Error(`save failed`))
	await settle()

	save_queue.save_if_not_already_saving()
	await settle()
	assert.equal(started_saves.length, 2)

	started_save(1).resolve()
	await settle()
	const saved = save_queue.save()
	await settle()
	started_save(2).resolve()
	await saved
})
