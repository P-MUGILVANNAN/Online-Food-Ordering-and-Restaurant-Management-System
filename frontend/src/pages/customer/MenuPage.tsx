import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Filter, Search } from 'lucide-react';
import { api } from '../../services/api';
import { Category, FoodItem } from '../../types';
import { FoodCard } from '../../components/customer/FoodCard';
import { FoodCardSkeleton } from '../../components/common/Skeletons';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const { selectedBranchId } = useAppSelector((s) => s.cart);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [dietaryType, setDietaryType] = useState('');
  const [sort, setSort] = useState('popular');
  const [minRating, setMinRating] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const catParam = searchParams.get('category') || '';
    const searchParam = searchParams.get('search') || '';
    if (catParam !== category) setCategory(catParam);
    if (searchParam !== search) setSearch(searchParam);
  }, [searchParams]);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: favourites = [] } = useQuery<{ foodItemId: { _id: string } }[]>({
    queryKey: ['favourites', isAuthenticated],
    enabled: isAuthenticated,
    queryFn: async () => (await api.get('/favourites')).data.data,
  });

  const favIds = new Set(favourites.map((f) => f.foodItemId?._id));

  const { data: foodsRes, isLoading } = useQuery({
    queryKey: ['foods', debouncedSearch, category, dietaryType, sort, minRating, page],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (category) params.set('category', category);
      if (dietaryType) params.set('dietaryType', dietaryType);
      if (sort) params.set('sort', sort);
      if (minRating) params.set('minRating', minRating);
      params.set('page', String(page));
      params.set('limit', '12');
      return (await api.get(`/foods?${params.toString()}`)).data;
    },
  });

  const addToCartMut = useMutation({
    mutationFn: async (food: FoodItem) =>
      api.post('/cart/items', {
        foodItemId: food._id,
        branchId: selectedBranchId || undefined,
        quantity: 1,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      dispatch(addToast({ type: 'success', message: 'Added to cart' }));
    },
    onError: () => {
      dispatch(addToast({ type: 'error', message: 'Could not add item to cart' }));
    },
  });

  const toggleFavMut = useMutation({
    mutationFn: async (foodItemId: string) => api.post('/favourites/toggle', { foodItemId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['favourites'] }),
  });

  const foods: FoodItem[] = foodsRes?.data || [];
  const meta = foodsRes?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#1F2937]">Our Menu</h1>
          <p className="text-sm text-gray-500">
            Showing {foods.length} of {meta.total} freshly prepared dishes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              className="pl-9 pr-4 py-2 text-sm rounded-xl bg-white border border-orange-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <select
            value={dietaryType}
            onChange={(e) => {
              setDietaryType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-xl bg-white border border-orange-100"
          >
            <option value="">All Dietary</option>
            <option value="veg">Veg</option>
            <option value="non-veg">Non-Veg</option>
            <option value="vegan">Vegan</option>
            <option value="egg">Egg</option>
          </select>

          <select
            value={minRating}
            onChange={(e) => {
              setMinRating(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-xl bg-white border border-orange-100"
          >
            <option value="">Any Rating</option>
            <option value="4">4.0+ Stars</option>
            <option value="4.5">4.5+ Stars</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl bg-white border border-orange-100"
          >
            <option value="popular">Most Popular</option>
            <option value="rating">Highest Rated</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest</option>
          </select>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6">
        <button
          onClick={() => {
            setCategory('');
            setSearchParams({});
            setPage(1);
          }}
          className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
            !category
              ? 'bg-[#EA580C] text-white'
              : 'bg-white text-gray-700 border border-orange-100 hover:border-[#EA580C]'
          }`}
        >
          All Items
        </button>
        {categories.map((cat) => (
          <button
            key={cat._id}
            onClick={() => {
              setCategory(cat.slug);
              setSearchParams({ category: cat.slug });
              setPage(1);
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              category === cat.slug
                ? 'bg-[#EA580C] text-white'
                : 'bg-white text-gray-700 border border-orange-100 hover:border-[#EA580C]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Food Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <FoodCardSkeleton key={i} />
          ))}
        </div>
      ) : foods.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-orange-100">
          <Filter className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <h3 className="font-semibold text-lg text-[#1F2937]">No dishes match your filters</h3>
          <p className="text-sm text-gray-500 mt-1">Try clearing filters or searching another dish.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {foods.map((food) => (
            <FoodCard
              key={food._id}
              food={food}
              isFavourite={favIds.has(food._id)}
              onToggleFavourite={(id) => {
                if (!isAuthenticated) return navigate('/login');
                toggleFavMut.mutate(id);
              }}
              onAddToCart={(f) => {
                if (!isAuthenticated) return navigate('/login');
                addToCartMut.mutate(f);
              }}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-10">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-4 py-2 rounded-xl bg-white border border-orange-100 text-sm font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm font-medium px-3">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 rounded-xl bg-white border border-orange-100 text-sm font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
