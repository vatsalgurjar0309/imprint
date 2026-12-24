import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseEnv, isSupabaseConfigured } from '@/lib/supabase/env'

function isProtectedAdminPath(pathname: string) {
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

function isProtectedOwnerPath(pathname: string) {
  return (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/owner' ||
    pathname.startsWith('/owner/')
  )
}

function needsSessionRefresh(pathname: string) {
  return (
    isProtectedAdminPath(pathname) ||
    isProtectedOwnerPath(pathname) ||
    pathname === '/login' ||
    pathname.startsWith('/auth/')
  )
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Fast path: skip Supabase network round-trip on public pages & public APIs
  if (!isSupabaseConfigured() || !needsSessionRefresh(pathname)) {
    return NextResponse.next()
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const { url, anonKey } = getSupabaseEnv()
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value)
        }
        response = NextResponse.next({
          request,
        })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
      },
    },
  })

  const needsAuthCheck = isProtectedAdminPath(pathname) || isProtectedOwnerPath(pathname)

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!needsAuthCheck) {
    return response
  }

  if (!user) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('next', pathname)
    loginUrl.searchParams.set('reason', 'auth_required')
    return NextResponse.redirect(loginUrl)
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  const role = profile?.role ?? 'customer'

  if (isProtectedAdminPath(pathname)) {
    if (role !== 'super_admin') {
      const target =
        role === 'shop_owner' || role === 'shop_staff'
          ? new URL('/dashboard?reason=unauthorized', request.url)
          : new URL('/login?reason=unauthorized', request.url)
      return NextResponse.redirect(target)
    }
    return response
  }

  if (isProtectedOwnerPath(pathname)) {
    if (role === 'super_admin') {
      return NextResponse.redirect(new URL('/admin', request.url))
    }
    if (role !== 'shop_owner' && role !== 'shop_staff') {
      return NextResponse.redirect(new URL('/login?reason=unauthorized', request.url))
    }
    if (pathname === '/owner' || pathname.startsWith('/owner/')) {
      const mapped = pathname.replace(/^\/owner/, '/dashboard')
      return NextResponse.redirect(new URL(mapped, request.url))
    }
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
