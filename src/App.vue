<template>
  <div>
    <div class="container">
      <Base/>
    </div>
  </div>
</template>

<script>
import Base from './components/Base.vue'

export default {
  name: 'App',
  components: {
    Base
  }
}
</script>


<style>
  /* Keep Bootstrap 4's teal for text-info; Bootstrap 5 switched it to a brighter cyan.
     html:root outranks Bootstrap's own :root, which loads after this file. */
  html:root {
    --bs-info: #17a2b8;
    --bs-info-rgb: 23, 162, 184;
  }
  /* The app uses .row as a plain flex wrapper. Bootstrap 5 makes every row child
     full-width with gutter padding, which stacks the word chips and indents headings,
     so restore Bootstrap 4's sizing for anything that isn't a grid column. */
  /* Bootstrap 5 underlines links by default; Bootstrap 4 only did on hover. */
  html a {
    text-decoration: none;
  }
  html a:hover {
    text-decoration: underline;
  }
  .row > :not([class*="col"]) {
    width: auto;
  }
  .row > :is(h1, h2, h3, h4, h5, h6) {
    padding-left: 0;
    padding-right: 0;
  }
</style>
