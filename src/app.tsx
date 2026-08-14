import { Routes, Route } from "react-router-dom";
import { Layout } from "@/components/Layout";
import HomePage from "@/pages/HomePage/HomePage";
import LessonPage from "@/pages/LessonPage/LessonPage";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";

export default function App() {
  // 双保险：确保标签页标题正确
  document.title = "Three.js 学堂";

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="lesson/:chapterId/:sectionId" element={<LessonPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
