"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { translateStringToAr } from "@/i18n/translations";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "SVG"]);
const TRANSLATABLE_ATTRS = ["placeholder", "title", "aria-label"] as const;

const originalTextMap = new WeakMap<Text, string>();
const translatedTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Record<string, string>>();

function processNode(root: Node, locale: "en" | "ar") {
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  );

  let current: Node | null = root;
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) {
      const textNode = current as Text;
      const parentEl = textNode.parentElement;
      const parentTag = parentEl?.tagName ?? "";
      if (!SKIP_TAGS.has(parentTag)) {
        const curVal = textNode.nodeValue ?? "";
        if (locale === "ar") {
          const prevTranslated = translatedTextMap.get(textNode);
          if (curVal !== prevTranslated) {
            if (parentTag === "OPTION" && parentEl && !parentEl.hasAttribute("value")) {
              parentEl.setAttribute("value", curVal.trim());
            }
            originalTextMap.set(textNode, curVal);
            const ar = translateStringToAr(curVal);
            if (ar && ar !== curVal) {
              translatedTextMap.set(textNode, ar);
              textNode.nodeValue = ar;
            }
          }
        } else {
          const orig = originalTextMap.get(textNode);
          const prevTranslated = translatedTextMap.get(textNode);
          if (orig !== undefined && curVal === prevTranslated) {
            textNode.nodeValue = orig;
          }
        }
      }
    } else if (current.nodeType === Node.ELEMENT_NODE) {
      const el = current as Element;
      if (!SKIP_TAGS.has(el.tagName)) {
        let savedAttrs = originalAttrMap.get(el);
        for (const attr of TRANSLATABLE_ATTRS) {
          const val = el.getAttribute(attr);
          if (!val) continue;
          if (locale === "ar") {
            const ar = translateStringToAr(val);
            if (ar && ar !== val) {
              if (!savedAttrs) {
                savedAttrs = {};
                originalAttrMap.set(el, savedAttrs);
              }
              if (!(attr in savedAttrs)) {
                savedAttrs[attr] = val;
              }
              el.setAttribute(attr, ar);
            }
          } else if (savedAttrs && attr in savedAttrs) {
            el.setAttribute(attr, savedAttrs[attr]);
          }
        }
      }
    }
    current = walker.nextNode();
  }
}

export default function DomTranslator() {
  const { locale } = useAuth();

  useEffect(() => {
    if (typeof document === "undefined") return;

    processNode(document.body, locale);

    if (locale !== "ar") return;

    let rafId: number | null = null;
    const pendingRoots = new Set<Node>();

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList") {
          m.addedNodes.forEach((n) => pendingRoots.add(n));
        } else if (m.type === "characterData" && m.target) {
          pendingRoots.add(m.target);
        }
      }
      if (pendingRoots.size > 0 && rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          pendingRoots.forEach((n) => {
            if (n.isConnected) processNode(n, "ar");
          });
          pendingRoots.clear();
        });
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [locale]);

  return null;
}
