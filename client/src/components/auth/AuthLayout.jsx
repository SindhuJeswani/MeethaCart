import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import Logo from '../common/Logo';
import Container from '../common/Container';
import {
  fadeUp,
  slideInLeft,
  staggerContainer,
  staggerItem,
  TIMING,
  EASING
} from '../../animations/motion';

/** Sign-in and sign-up pages: short introduction on the left, form on the right */
const AuthLayout = ({
  headline,
  benefits = [],
  footerNote = 'We check every email with a code',
  formTitle,
  formSubtitle,
  footerLinkText,
  footerLinkAction,
  footerLinkTo,
  children
}) => {
  return (
    <section className="w-full flex-1 flex flex-col justify-center py-8 lg:py-12 lg:min-h-[calc(100dvh-64px-49px)]">
      <Container className="h-full flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch w-full">

          {/* ── LEFT INFO PANEL (Desktop only, rich artisan presentation) ── */}
          <motion.div
            variants={slideInLeft}
            initial="hidden"
            animate="visible"
            className="hidden lg:flex flex-col justify-between p-10 bg-chocolate text-white rounded-2xl min-h-[520px]"
          >
            {/* Top: logo */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: TIMING.normal, ease: EASING.out }}
              className="flex items-center"
            >
              <Logo variant="light" size="md" />
            </motion.div>

            {/* Middle: Headline & Benefits */}
            <div className="my-auto py-8 space-y-6">
              <motion.h2
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: TIMING.normal, delay: 0.1, ease: EASING.out }}
                className="font-serif text-2xl lg:text-3xl font-bold text-white/95 leading-snug tracking-tight"
              >
                {headline}
              </motion.h2>

              <motion.div
                variants={staggerContainer(0.08, 0.15)}
                initial="hidden"
                animate="visible"
                className="space-y-4 text-sm text-white/85"
              >
                {benefits.map((benefit, idx) => (
                  <motion.div key={idx} variants={staggerItem} className="flex items-start gap-3.5">
                    <div className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0 mt-0.5 border border-amber-300/30">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <span className="leading-relaxed font-normal">{benefit}</span>
                  </motion.div>
                ))}
              </motion.div>
            </div>

            {/* Bottom: OTP Verification badge */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35, duration: TIMING.normal }}
              className="pt-6 border-t border-white/10 text-sm text-white/80"
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-caramel-light shrink-0" />
                <span className="font-medium">{footerNote}</span>
              </div>
            </motion.div>
          </motion.div>

          {/* ── RIGHT FORM PANEL (Floating bespoke card) ── */}
          <div className="flex flex-col justify-center w-full min-w-0">

            {/* Mobile Header (Hidden on Desktop) */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:hidden mb-6 text-center"
            >
              <div className="flex justify-center mb-3">
                <Logo variant="dark" size="sm" />
              </div>
              <h1 className="page-title">
                {formTitle}
              </h1>
              {formSubtitle && (
                <p className="mt-1 text-xs text-bakery-600 font-normal">{formSubtitle}</p>
              )}
            </motion.div>

            {/* Desktop Header */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: TIMING.normal, ease: EASING.out }}
              className="hidden lg:block mb-5"
            >
              <h1 className="page-title">
                {formTitle}
              </h1>
              {formSubtitle && (
                <p className="mt-1.5 text-sm text-bakery-600 font-normal leading-relaxed">{formSubtitle}</p>
              )}
            </motion.div>

            {/* Floating Form Card — Bespoke Depth, Soft Layered Shadows, Breathable Padding */}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="card-bakery p-5 sm:p-8"
            >
              {children}
            </motion.div>

            {/* Footer Sign in / Sign up Link */}
            {footerLinkText && footerLinkTo && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25 }}
                className="mt-5 text-center text-xs sm:text-sm text-bakery-600"
              >
                <span>{footerLinkText} </span>
                <Link
                  to={footerLinkTo}
                  className="font-bold text-caramel hover:text-caramel-dark transition-colors inline-block underline underline-offset-4"
                >
                  {footerLinkAction}
                </Link>
              </motion.div>
            )}

          </div>

        </div>
      </Container>
    </section>
  );
};

export default AuthLayout;
