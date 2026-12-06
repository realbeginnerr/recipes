// Presentation references from the published design; nutrition comes from our ingredient data.
const base = import.meta.env.BASE_URL

export const ingredientPresentation: Record<string, { image: string; category: string; preferImage?: boolean }> = {
  "냉면 사리": {
    "image": `${base}images/ingredients/냉면사리 (면사랑, 함흥냉면).webp`,
    "preferImage": true,
    "category": "탄수화물"
  },
  "뇨끼": {
    "image": `${base}images/ingredients/뇨끼 (파타타).webp`,
    "preferImage": true,
    "category": "탄수화물"
  },
  "다진마늘": {
    "image": `${base}images/ingredients/다진마늘.webp`,
    "preferImage": true,
    "category": "채소"
  },
  "다짐육 (호주산 소고기. 냉동. 지방함량 보통 15%)": {
    "image": `${base}images/ingredients/다짐육 (호주산 소고기냉동지방함량보통.webp`,
    "preferImage": true,
    "category": "단백질"
  },
  "다짐육 (돼지 뒷다리살)": {
    "image": `${base}images/ingredients/다짐육 (돼지 뒷다리살).webp`,
    "preferImage": true,
    "category": "단백질"
  },
  "단무지": {
    "image": `${base}images/ingredients/단무지.webp`,
    "preferImage": true,
    "category": "채소"
  },
  "단백질파우더": {
    "image": `${base}images/ingredients/단백질파우서.webp`,
    "preferImage": true,
    "category": "단백질"
  },
  "단백질 파우더": {
    "image": `${base}images/ingredients/단백질파우서.webp`,
    "preferImage": true,
    "category": "단백질"
  },
  "강력분 (백설. 밀가루)": {
    "image": `${base}images/ingredients/강력분 (백설. 밀가루).webp`,
    "preferImage": true,
    "category": "탄수화물"
  },
  "고추장 (저당. 해찬들)": {
    "image": `${base}images/ingredients/고추장 (저당. 해찬들).webp`,
    "category": "기타"
  },
  "고추장": {
    "image": `${base}images/ingredients/고추장.webp`,
    "category": "기타"
  },
  "굴소스 (저당. 청정원)": {
    "image": `${base}images/ingredients/굴소스 (저당. 청정원).webp`,
    "category": "기타"
  },
  "그린커리 페이스트 카레 (LOBO)": {
    "image": `${base}images/ingredients/그린커리 페이스트 카레 (LOBO).webp`,
    "category": "기타"
  },
  "김 (조미)": {
    "image": `${base}images/ingredients/김 (조미).webp`,
    "category": "기타"
  },
  "김밥김": {
    "image": `${base}images/ingredients/김밥김.webp`,
    "category": "기타"
  },
  "까나리액젓": {
    "image": `${base}images/ingredients/까나리액젓.webp`,
    "category": "기타"
  },
  "깨 (들깨가루)": {
    "image": `${base}images/ingredients/깨 (들깨가루).webp`,
    "category": "기타"
  },
  "깨 (참깨. 통깨)": {
    "image": `${base}images/ingredients/깨 (참깨. 통깨).webp`,
    "category": "기타"
  },
  "깻잎": {
    "image": `${base}images/ingredients/깻잎.webp`,
    "category": "기타"
  },
  "꽈리고추": {
    "image": `${base}images/ingredients/꽈리고추.webp`,
    "category": "기타"
  },
  "꿀": {
    "image": `${base}images/ingredients/꿀.webp`,
    "category": "기타"
  },
  "양파": {
    "image": `${base}images/ingredients/양파.webp`,
    "category": "채소류"
  },
  "가지": {
    "image": "",
    "category": "채소류"
  },
  "감자": {
    "image": `${base}images/ingredients/감자.webp`,
    "category": "탄수화물"
  },
  "고등어": {
    "image": `${base}images/ingredients/고등어.webp`,
    "category": "기타"
  },
  "고춧가루": {
    "image": `${base}images/ingredients/고춧가루.webp`,
    "category": "기타"
  },
  "밀가루": {
    "image": `${base}images/ingredients/강력분 (백설. 밀가루).webp`,
    "category": "탄수화물"
  },
  "닭가슴살": {
    "image": "https://images.unsplash.com/photo-1604503468506-a8da13d82791?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "고기류"
  },
  "연어": {
    "image": "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "두부": {
    "image": "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "현미": {
    "image": "https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "계란": {
    "image": `${base}images/ingredients/계란.webp`,
    "category": "기타"
  },
  "소고기": {
    "image": "https://images.unsplash.com/photo-1588347785102-2944a9f9e8c8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "고기류"
  },
  "브로콜리": {
    "image": "https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "채소류"
  },
  "고구마": {
    "image": `${base}images/ingredients/고구마.webp`,
    "category": "채소류"
  },
  "아보카도": {
    "image": "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "채소류"
  },
  "참치": {
    "image": "https://images.unsplash.com/photo-1571167366136-b57e973b7c39?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "퀴노아": {
    "image": "https://images.unsplash.com/photo-1586201375761-83865001e31c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "그릭 요거트": {
    "image": "https://images.unsplash.com/photo-1488477181946-6428a0291777?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "황태": {
    "image": "https://images.unsplash.com/photo-1534482421-64566f976cfa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "미역": {
    "image": "https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "채소류"
  },
  "새우": {
    "image": "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "기타"
  },
  "검은콩": {
    "image": "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400",
    "category": "채소류"
  }
}
