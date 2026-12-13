import { HashRouter, Route, Routes } from 'react-router-dom'
import { LESSONS } from './lessons/registry'
import { AboutPage } from './pages/AboutPage'
import { HomePage } from './pages/HomePage'
import { LessonPage } from './pages/LessonPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { Layout } from './ui/Layout'

/**
 * Routing.
 *
 * A hash router rather than a path router, and the reason is the host. GitHub Pages serves
 * static files and cannot rewrite unknown paths to the application, so a reader who reloads on
 * `/almost/ode` — or arrives there from a shared link — gets a 404 from the server before any
 * JavaScript runs. The usual workaround is to copy index.html to 404.html, which works and is a
 * trick: the server returns a 404 status for a page that exists, which breaks caching and tells
 * every crawler the page is gone.
 *
 * A hash route is uglier in the address bar and correct in every other respect.
 */
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          {LESSONS.map((lesson) => (
            <Route
              key={lesson.id}
              path={lesson.id}
              element={<LessonPage lesson={lesson} />}
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
