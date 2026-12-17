import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Flame, Sparkles, Star, Tag } from 'lucide-react';
import { api } from '../../services/api';
import { Category, FoodItem } from '../../types';
import { FoodCard } from '../../components/customer/FoodCard';
import { FoodCardSkeleton } from '../../components/common/Skeletons';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function HomePage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const { selectedBranchId } = useAppSelector((s) => s.cart);
  const [heroIdx, setHeroIdx] = useState(0);

  const { data: promotions = [] } = useQuery({
    queryKey: ['promotions'],
    queryFn: async () => (await api.get('/promotions')).data.data,
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: recommendations = [], isLoading: loadingRecs } = useQuery<FoodItem[]>({
    queryKey: ['recommendations', isAuthenticated],
    queryFn: async () => (await api.get('/analytics/recommendations')).data.data,
  });

  const { data: bestSellers = [] } = useQuery<FoodItem[]>({
    queryKey: ['foods', 'bestsellers'],
    queryFn: async () => (await api.get('/foods?isBestSeller=true&limit=8')).data.data,
  });

  const { data: chefSpecials = [] } = useQuery<FoodItem[]>({
    queryKey: ['foods', 'chefspecial'],
    queryFn: async () => (await api.get('/foods?isChefSpecial=true&limit=4')).data.data,
  });

  const { data: coupons = [] } = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => (await api.get('/coupons')).data.data,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', 'home'],
    queryFn: async () => (await api.get('/reviews')).data.data,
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
      dispatch(addToast({ type: 'success', message: 'Added to cart!' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({
          type: 'error',
          message: err.response?.data?.message || 'Please sign in to add items to cart',
        })
      );
    },
  });

  const handleAddToCart = (food: FoodItem) => {
    if (!isAuthenticated) {
      dispatch(addToast({ type: 'info', message: 'Please sign in to start ordering' }));
      navigate('/login');
      return;
    }
    addToCartMut.mutate(food);
  };

  const heroPromos = promotions.filter((p: { type: string }) => p.type === 'hero');
  const activeHero = heroPromos[heroIdx] || heroPromos[0];

  return (
    <div className="space-y-14 pb-12">
      {/* Hero Carousel */}
      <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 pt-6">
        <div className="relative rounded-3xl overflow-hidden bg-[#1F2937] text-white min-h-[360px] md:min-h-[420px] flex items-center shadow-card">
          {activeHero && (
            <img
              src={activeHero.imageUrl}
              alt={activeHero.title}
              className="absolute inset-0 w-full h-full object-cover opacity-45"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#1F2937] via-[#1F2937]/80 to-transparent" />
          <div className="relative z-10 p-8 md:p-14 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F59E0B] text-[#1F2937] text-xs font-bold uppercase tracking-wider mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              {activeHero?.badgeText || 'Freshly Crafted'}
            </span>
            <motion.h1
              key={activeHero?._id || 'default'}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="font-display text-3xl sm:text-5xl font-extrabold leading-tight mb-4"
            >
              {activeHero?.title || 'Authentic Flavors, Delivered Hot to Your Door'}
            </motion.h1>
            <p className="text-gray-200 text-sm sm:text-base mb-6">
              {activeHero?.subtitle ||
                'Explore 60+ freshly prepared dishes across Starters, Biryani, South Indian, North Indian, Pizzas & more.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold text-sm transition shadow-lg"
              >
                Explore Menu <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/reservations"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white font-semibold text-sm transition border border-white/20"
              >
                Reserve a Table
              </Link>
            </div>
          </div>

          {heroPromos.length > 1 && (
            <div className="absolute bottom-5 right-6 z-10 flex items-center gap-2">
              <button
                onClick={() => setHeroIdx((i) => (i - 1 + heroPromos.length) % heroPromos.length)}
                className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => setHeroIdx((i) => (i + 1) % heroPromos.length)}
                className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
                aria-label="Next slide"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Categories Carousel */}
      <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Explore Categories</h2>
            <p className="text-sm text-gray-500">Craving something specific? Jump right in.</p>
          </div>
          <Link to="/menu" className="text-sm font-semibold text-[#EA580C] hover:underline">
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-3 sm:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat._id}
              to={`/menu?category=${cat.slug}`}
              className="group bg-white rounded-2xl p-3 text-center shadow-soft hover:shadow-card border border-orange-100/70 transition"
            >
              <div className="w-16 h-16 mx-auto rounded-full overflow-hidden mb-2.5 bg-orange-50">
                <img
                  src={cat.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300'}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                />
              </div>
              <span className="text-xs font-semibold text-[#1F2937] group-hover:text-[#EA580C]">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Today's Offers */}
      {coupons.length > 0 && (
        <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
          <div className="flex items-center gap-2 mb-5">
            <Tag className="w-5 h-5 text-[#EA580C]" />
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Today’s Special Offers</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {coupons.slice(0, 4).map((c: { _id: string; code: string; title: string }) => (
              <div
                key={c._id}
                className="bg-gradient-to-br from-orange-500 to-amber-500 text-white rounded-2xl p-4 shadow-soft flex flex-col justify-between"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                    COUPON
                  </span>
                  <h3 className="font-bold text-base mt-2">{c.title}</h3>
                </div>
                <div className="mt-4 flex items-center justify-between bg-white/15 rounded-xl px-3 py-2">
                  <code className="font-mono font-bold text-sm">{c.code}</code>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(c.code);
                      dispatch(addToast({ type: 'success', message: `Copied ${c.code}` }));
                    }}
                    className="text-xs font-semibold underline"
                  >
                    Copy
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recommended Dishes */}
      <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">
              {isAuthenticated ? 'Recommended For You' : 'Popular & Trending Dishes'}
            </h2>
            <p className="text-sm text-gray-500">
              {isAuthenticated
                ? 'Personalized picks from your order history and dietary preferences'
                : 'Most loved dishes ordered by our guests'}
            </p>
          </div>
          <Link to="/menu" className="text-sm font-semibold text-[#EA580C] hover:underline">
            See full menu →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {loadingRecs
            ? [1, 2, 3, 4].map((i) => <FoodCardSkeleton key={i} />)
            : recommendations
                .slice(0, 8)
                .map((food) => (
                  <FoodCard key={food._id} food={food} onAddToCart={handleAddToCart} />
                ))}
        </div>
      </section>

      {/* Best Sellers */}
      {bestSellers.length > 0 && (
        <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
          <div className="flex items-center gap-2 mb-6">
            <Flame className="w-6 h-6 text-[#EA580C]" />
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Best-Selling Dishes</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {bestSellers.slice(0, 4).map((food) => (
              <FoodCard key={food._id} food={food} onAddToCart={handleAddToCart} />
            ))}
          </div>
        </section>
      )}

      {/* Chef's Specials */}
      {chefSpecials.length > 0 && (
        <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Chef’s Specials</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {chefSpecials.map((food) => (
              <FoodCard key={food._id} food={food} onAddToCart={handleAddToCart} />
            ))}
          </div>
        </section>
      )}

      {/* Customer Testimonials */}
      {reviews.length > 0 && (
        <section className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10">
          <h2 className="font-display text-2xl font-bold text-[#1F2937] mb-6">
            What Our Guests Say
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 3).map((r: { _id: string; rating: number; comment: string; customerId?: { name: string }; foodItemId?: { name: string } }) => (
              <div
                key={r._id}
                className="bg-white rounded-2xl p-6 shadow-soft border border-orange-100"
              >
                <div className="flex items-center gap-1 text-[#F59E0B] mb-3">
                  {Array.from({ length: r.rating }).map((_, idx) => (
                    <Star key={idx} className="w-4 h-4 fill-[#F59E0B]" />
                  ))}
                </div>
                <p className="text-sm text-gray-700 italic mb-4">“{r.comment}”</p>
                <div className="text-xs font-semibold text-[#1F2937]">
                  {r.customerId?.name || 'Verified Guest'}
                  {r.foodItemId?.name && (
                    <span className="text-gray-400 font-normal"> • {r.foodItemId.name}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
