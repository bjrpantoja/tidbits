<template>
  <main class="setup">
    <h1>Almost there</h1>
    <p>Firebase isn't configured yet.</p>
    <ol>
      <li>Copy <code>.env.example</code> to <code>.env.local</code> in the project root.</li>
      <li>
        Fill it in from Firebase console → Project settings → Your apps → Web app → SDK setup and
        configuration.
      </li>
      <li>Restart <code>npm run dev</code>.</li>
    </ol>
  </main>
</template>

<style scoped>
.setup {
  max-width: 480px;
  margin: 0 auto;
  padding: 48px 16px;
}
li {
  margin-bottom: 8px;
}
</style>
