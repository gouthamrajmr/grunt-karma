const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const source = fs.readFileSync(path.join(__dirname, '../tasks/grunt-karma.js'), 'utf8')

async function runTask (version, parseConfig) {
  const started = []
  const errors = []
  const module = { exports: {} }
  const karma = {
    config: { parseConfig },
    Server: class {
      constructor (config, done) {
        this.config = config
        this.done = done
      }

      start () {
        started.push(this.config)
        this.done(0)
      }
    }
  }
  vm.runInNewContext(source, {
    module,
    process: { argv: ['node', 'grunt'] },
    require (name) {
      if (name === 'karma') return karma
      if (name === 'karma/package.json') return { version }
      return require(name)
    }
  })

  const result = await new Promise(resolve => {
    module.exports({
      log: { error: error => errors.push(error) },
      registerMultiTask (name, description, task) {
        task.call({
          async: () => resolve,
          options: defaults => ({ ...defaults, client: null }),
          data: { client: { args: ['example'] } },
          files: [],
          flags: {}
        })
      }
    })
  })
  return { result, started, errors }
}

test('Karma 5 passes options to Server without parsing first', async () => {
  const run = await runTask('5.0.1', () => assert.fail('unexpected config parse'))
  assert.equal(run.result, true)
  assert.deepEqual(run.started[0].client.args, ['example'])
})

test('Karma 6 starts with the resolved config', async () => {
  const resolved = { resolved: true }
  const run = await runTask('6.4.4', () => Promise.resolve(resolved))
  assert.equal(run.result, true)
  assert.equal(run.started[0], resolved)
})

test('Karma 6 reports rejected config without starting a server', async () => {
  const error = new Error('invalid config')
  const run = await runTask('6.4.4', () => Promise.reject(error))
  assert.equal(run.result, false)
  assert.deepEqual(run.errors, [error])
  assert.deepEqual(run.started, [])
})
